import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useDragControls } from 'framer-motion';
import { X, ChevronRight, Plus, ListChecks, Check, Wrench, MessageSquare } from 'lucide-react';
import useEsMovil from '@/lib/useEsMovil';
import { catStyle, colorTexto, ACTIVITY_COLORS } from '@/lib/constants';
import { ymd, DIAS, DIAS_CORTO, MESES_CORTO, fmtHora, fmtRangoHoras } from '@/lib/time';
import { useTheme } from '@/context/ThemeContext';

const START_HOUR = 7;
const END_HOUR = 20;
const HOUR_H = 56;

// Minimum width (in %) a day column can be shrunk to when resizing manually.
const MIN_COL_PCT = 8;

function toMin(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }

// Convert a vertical offset (px) inside a day column into a snapped HH:MM time.
function timeFromOffset(offsetY) {
  let minutes = START_HOUR * 60 + (offsetY / HOUR_H) * 60;
  minutes = Math.round(minutes / 30) * 30; // snap to 30-minute steps
  minutes = Math.max(START_HOUR * 60, Math.min(minutes, END_HOUR * 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function startOfWeek(date) {
  const d = new Date(date); const day = (d.getDay() + 6) % 7; // Monday=0
  d.setDate(d.getDate() - day); d.setHours(0, 0, 0, 0); return d;
}
export function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }

// Domingo visible todos los meses (pedido del usuario, 2026-11-27). Antes solo
// salía en octubre y noviembre; se deja la función por si vuelve a limitarse.
function isSundayVisibleMonth(_date) {
  return true;
}

// Allow events to provide an explicit `color` (e.g. reservation status) that overrides category color.
function evStyle(ev, isDark) {
  const e = ev.color ? { solid: ev.color, tint: `${ev.color}${isDark ? '33' : '1f'}` } : catStyle(ev.category, isDark);
  return { ...e, texto: colorTexto(e.solid, isDark) }; // texto: el mismo tono, legible en letra pequeña
}

// Line height (px) used by the event title, matched to text-[11px] leading-[14px].
const TITLE_LINE_H = 14;
// Line height (px) used by the owner/time subtitle, matched to text-[9px]/text-[10px] leading-[14px].
const SUBTITLE_LINE_H = 14;
// Vertical padding inside the block (py-1 = 4px top + 4px bottom).
const BLOCK_V_PADDING = 8;

// Multi-line clamp so text wraps to fill the block instead of being forced onto
// a single truncated line — mirrors how Google Calendar sizes event titles.
function clampStyle(lines) {
  return {
    display: '-webkit-box',
    WebkitLineClamp: lines,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  };
}

function EventBlock({ ev, isDark, onClick, compact, draggable, onDragStart, onDragEnd, col = 0, totalCols = 1, grande = false }) {
  const { solid, tint, texto } = evStyle(ev, isDark);
  const top = ((toMin(ev.start_time) - START_HOUR * 60) / 60) * HOUR_H;
  // Alto según la duración real (sin inflarlo): así una de 30 min no se monta sobre la siguiente.
  const height = Math.max(22, ((toMin(ev.end_time) - toMin(ev.start_time)) / 60) * HOUR_H - 3);
  // Corta (hasta ~40 min): todo en una sola línea, para que el texto no se salga del recuadro.
  const bajo = height < 44;

  const subtitleLines = (esVariosDias(ev) ? 1 : 0) + (ev.owner_name || (!compact && !esVariosDias(ev)) ? 1 : 0);
  const availableForTitle = height - BLOCK_V_PADDING - subtitleLines * SUBTITLE_LINE_H;
  // At least 1 line, but let the title use as many lines as the block's real height allows.
  const titleLines = Math.max(1, Math.min(6, Math.floor(availableForTitle / TITLE_LINE_H)));

  // When two or more events overlap in time, split the column's width between
  // them (like Google Calendar) instead of stacking them on top of each other.
  const widthPct = 100 / totalCols;
  const leftPct = col * widthPct;
  const GUTTER = 2; // px gap between side-by-side events

  // Las de varios días se pintan en cada día que duran; no se arrastran (moverlas
  // un día cambiaría todo el rango) y muestran su rango de fechas.
  const variosDias = esVariosDias(ev);
  const canDrag = draggable && !ev.foreign && !ev.is_vacation && !variosDias;

  return (
    <button
      type="button"
      draggable={canDrag}
      onDragStart={(e) => { if (!canDrag) return; e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; onDragStart?.(ev); }}
      onDragEnd={() => onDragEnd?.()}
      onClick={(e) => { e.stopPropagation(); onClick?.(ev); }}
      className={`absolute rounded-[10px] sm:rounded-[12px] px-[3px] sm:px-2 ${bajo ? 'py-0.5' : 'py-1'} text-left overflow-hidden border shadow-xs hover:shadow-card transition-[transform,box-shadow] z-10 ${canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
      style={{
        top, height, background: tint, borderColor: solid, borderStyle: ev.pending ? 'dashed' : 'solid',
        left: `calc(${leftPct}% + ${GUTTER}px)`,
        width: `calc(${widthPct}% - ${GUTTER * 2}px)`,
      }}
      data-testid="calendar-event-block">
      {bajo ? (
        <span className="flex h-full min-w-0 items-center gap-1.5 pl-[3px] sm:pl-1.5" style={{ borderLeft: `3px solid ${solid}` }}>
          <span className={`min-w-0 truncate font-semibold leading-[14px] ${grande ? 'text-xs sm:text-[11px]' : 'text-[11px]'}`} style={{ color: texto }}>
            {ev.mant && <IconoMant />}{seRepite(ev) && <IconoRepite />}{ev.title}
          </span>
          {(ev.owner_name || !compact) && (
            <span className={`shrink-0 text-[11px] sm:text-[10px] leading-[14px] ${grande ? '' : 'hidden sm:inline'} ${ev.owner_name ? 'font-medium' : 'text-muted-foreground'}`} style={ev.owner_name ? { color: texto } : undefined}>
              {ev.owner_name || fmtHora(ev.start_time)}
            </span>
          )}
        </span>
      ) : (
      <span className="block h-full pl-[3px] sm:pl-1.5" style={{ borderLeft: `3px solid ${solid}` }}>
        <span
          className={`block sm:text-[11px] font-semibold leading-[14px] whitespace-normal [hyphens:auto] [overflow-wrap:anywhere] sm:[overflow-wrap:break-word] ${grande ? 'text-xs' : 'text-[11px]'}`}
          style={{ color: texto, ...clampStyle(titleLines) }}
        >
          {ev.mant && <IconoMant />}{seRepite(ev) && <IconoRepite />}{ev.title}
          {/* notas de la actividad (Inicio las cuenta y las pone en ev.notas) */}
          {ev.notas > 0 && (
            <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-white/75 px-1.5 align-[1px] text-[10px] font-semibold dark:bg-black/30" title={`${ev.notas} ${ev.notas === 1 ? 'nota' : 'notas'}`} data-testid="calendar-event-notas">
              <MessageSquare className="h-2.5 w-2.5" />{ev.notas}
            </span>
          )}
        </span>
        {variosDias && (
          <span className="block text-[11px] sm:text-[10px] font-medium leading-[14px] truncate" style={{ color: texto }}>
            {rangoCortoCal(ev)} · {fmtRangoHoras(ev.start_time, ev.end_time)}
          </span>
        )}
        {ev.owner_name && (
          <span className="block text-[11px] sm:text-[10px] font-medium leading-[14px] truncate" style={{ color: texto }}>
            {ev.owner_name}
          </span>
        )}
        {!compact && !ev.owner_name && !variosDias && (
          <span className="block text-[11px] sm:text-[10px] leading-[14px] text-muted-foreground truncate">
            {/* Semana en el teléfono: solo cabe la hora de inicio */}
            {grande ? fmtRangoHoras(ev.start_time, ev.end_time) : (
              <><span className="sm:hidden">{fmtHora(ev.start_time, { corto: true })}</span><span className="hidden sm:inline">{fmtRangoHoras(ev.start_time, ev.end_time)}</span></>
            )}
          </span>
        )}
      </span>
      )}
    </button>
  );
}

/* ── Actividades que se CRUZAN ─────────────────────────────────────────────
   Se agrupan por día de forma encadenada (A cruza con B y B con C → un grupo,
   aunque A y C no se crucen). Un grupo de 2 o más se dibuja como UN bloque a
   todo el ancho (de la hora más temprana al fin más tardío) con la primera
   actividad, "+N más" y una rayita de color por actividad; al tocarlo sube
   una hoja con la lista. En la vista Día, un grupo de exactamente 2 va lado
   a lado. Igual en PC y en celular. */
function gruposDelDia(evs) {
  const orden = [...evs].sort((a, b) => toMin(a.start_time) - toMin(b.start_time) || toMin(b.end_time) - toMin(a.end_time));
  const grupos = [];
  let actual = null;
  let fin = -Infinity;
  orden.forEach((ev) => {
    if (actual && toMin(ev.start_time) < fin) {
      actual.push(ev);
      fin = Math.max(fin, toMin(ev.end_time));
    } else {
      actual = [ev];
      grupos.push(actual);
      fin = toMin(ev.end_time);
    }
  });
  return grupos;
}

// Colores para distinguir las actividades de un grupo: la primera que usa un
// color lo conserva; las que lo repiten toman otro de la paleta que nadie del
// grupo use (solo en la vista; el color guardado de la actividad no cambia).
const PALETA_CONTRASTE = ['#1e395e', '#ec9032', '#16a34a', '#712146', '#0d9488', '#dc2626', '#e0a800', '#64748b', '#3cbef6', '#00a5df']
  .filter((c) => ACTIVITY_COLORS.some((a) => a.value === c));
function coloresDelGrupo(evs, isDark) {
  const propios = evs.map((e) => evStyle(e, isDark).solid.toLowerCase());
  const usados = new Set(propios);
  const vistos = new Set();
  return propios.map((c) => {
    if (!vistos.has(c)) { vistos.add(c); return c; }
    const libre = PALETA_CONTRASTE.find((p) => !usados.has(p.toLowerCase()));
    if (!libre) return c; // más actividades que colores: se repite
    usados.add(libre.toLowerCase());
    return libre;
  });
}

const PillMas = ({ n }) => (
  <span className="inline-block shrink-0 rounded-full border border-border bg-card px-1.5 text-[10px] font-bold leading-[16px] text-foreground">+{n}<span className="hidden sm:inline"> más</span></span>
);

// Tareas de tienda "todo el día": franja arriba de la cuadrícula, en la agenda
// del responsable y de quien la creó. Al tocarla abre la tarea (onTareaClick).
const CHIP_TAREA_H = 20;
const PRIO_COLOR = { alta: '#dc2626', media: '#ec9032', baja: '#64748b' };
export const tareasDeDia = (tareas, ds) => (tareas || []).filter((t) => t.fecha_limite === ds);

// Mantenimientos de activos: se pintan como actividades (ev.mant) con una
// llave inglesa delante del título; no se arrastran (su fecha se cambia en la
// planificación).
export const MANT_COLOR = '#7c3aed';
const IconoMant = () => <Wrench className="inline h-3 w-3 -mt-0.5 mr-0.5" aria-label="Mantenimiento" />;

function ChipTarea({ t, onClick }) {
  // terminada (cerrada): gris con ✓, para distinguirla de lo pendiente.
  const terminada = t.estado === 'cerrada';
  const { isDark } = useTheme();
  const color = terminada ? '#94a3b8' : (t.vencida ? '#dc2626' : (PRIO_COLOR[t.prioridad] || PRIO_COLOR.media));
  const Icon = terminada ? Check : ListChecks;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick?.(t); }}
      title={`Tarea${terminada ? ' (terminada)' : ''}: ${t.titulo}${t.fecha_limite ? ` · ${terminada ? 'era para' : 'vence'} ${t.fecha_limite}` : ''}`}
      className="flex w-full items-center gap-1 overflow-hidden rounded-md border px-1 text-left font-semibold leading-none"
      style={{ height: CHIP_TAREA_H - 2, background: `${color}22`, borderColor: color, color: colorTexto(color, isDark) }}
      data-testid="calendar-tarea-chip">
      <Icon className="h-3 w-3 shrink-0" strokeWidth={terminada ? 3 : 2} />
      <span className={`truncate text-[11px] sm:text-[10px] ${terminada ? 'font-medium' : ''}`}>{t.titulo}</span>
    </button>
  );
}

function BloqueGrupo({ evs, isDark, onClick, abierto }) {
  const primera = evs[0];
  const { solid, tint, texto } = evStyle(primera, isDark);
  const inicio = Math.min(...evs.map((e) => toMin(e.start_time)));
  const fin = Math.max(...evs.map((e) => toMin(e.end_time)));
  const top = ((inicio - START_HOUR * 60) / 60) * HOUR_H;
  const height = Math.max(22, ((fin - inicio) / 60) * HOUR_H - 3);
  const bajo = height < 44;
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick?.(e.currentTarget); }}
      aria-haspopup="dialog" aria-expanded={!!abierto}
      aria-label={`${evs.length} actividades de ${evs[0].start_time} a ${evs.reduce((m, e) => (e.end_time > m ? e.end_time : m), '00:00')}: ${evs.map((e) => e.title).join(', ')}`}
      className="absolute z-10 flex overflow-hidden rounded-[12px] border px-2 py-1 text-left shadow-xs hover:shadow-card transition-[transform,box-shadow] cursor-pointer"
      style={{
        top, height, left: 2, right: 2, background: tint, borderColor: solid,
        // resaltado mientras su panel está abierto
        boxShadow: abierto ? `0 0 0 2px ${solid}` : undefined, zIndex: abierto ? 20 : undefined,
      }}
      title={evs.map((e) => `${fmtHora(e.start_time)} ${e.title}`).join('\n')}
      data-testid="calendar-event-group">
      {/* una rayita apilada por cada actividad del grupo, con su color */}
      <span className="mr-1.5 flex w-[4px] shrink-0 flex-col gap-[2px]">
        {coloresDelGrupo(evs, isDark).map((c, i) => <span key={`${evs[i].id}-${i}`} className="min-h-[3px] flex-1 rounded-full" style={{ background: c }} />)}
      </span>
      {bajo ? (
        <span className="flex min-w-0 flex-1 items-center gap-1">
          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold leading-[14px]" style={{ color: texto }}>{primera.title}</span>
          <PillMas n={evs.length - 1} />
        </span>
      ) : (
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold leading-[14px] break-words" style={{ color: texto, ...clampStyle(height < 70 ? 1 : 3) }}>
            {seRepite(primera) && <IconoRepite />}{primera.title}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="text-[11px] sm:text-[10px] font-medium leading-[14px]" style={{ color: texto }}>{fmtHora(primera.start_time)}</span>
            <PillMas n={evs.length - 1} />
          </span>
        </span>
      )}
    </button>
  );
}

const tituloDia = (d) => `${DIAS[d.getDay()].charAt(0).toUpperCase()}${DIAS[d.getDay()].slice(1)} ${d.getDate()} ${MESES_CORTO[d.getMonth()]}`;
const inicialesDe = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

// Participantes de una fila: hasta 3 avatares + "+N"; si es uno, su nombre.
function Participantes({ ev }) {
  if (ev.mant) return <span className="truncate text-xs text-muted-foreground">Mantenimiento · {ev.datos?.rol === 'supervisor' ? 'lo supervisas' : 'te toca'}</span>;
  const lista = (ev.participants || []).filter((p) => p.name);
  if (!lista.length) return <span className="text-xs text-muted-foreground">Sin participantes</span>;
  if (lista.length === 1) return <span className="truncate text-xs text-muted-foreground">{lista[0].name}</span>;
  return (
    <span className="flex items-center" title={lista.map((p) => p.name).join(', ')}>
      {lista.slice(0, 3).map((p, i) => (
        <span key={p.user_id || i}
          className={`grid h-6 w-6 place-items-center rounded-full border-2 border-card bg-[rgba(0,165,223,0.14)] text-[9px] font-semibold text-[#1e395e] dark:text-[#3cbef6] ${i ? '-ml-1.5' : ''}`}>
          {inicialesDe(p.name)}
        </span>
      ))}
      {lista.length > 3 && <span className="ml-1 text-xs font-medium text-muted-foreground">+{lista.length - 3}</span>}
    </span>
  );
}

// Encabezado, lista y pie del panel (igual en PC y celular).
function ContenidoGrupo({ grupo, isDark, onClose, onPick, onNuevo, movil, primeraRef, tituloId }) {
  const { dia, evs } = grupo;
  const inicio = evs.reduce((m, e) => (e.start_time < m ? e.start_time : m), '99:99');
  const fin = evs.reduce((m, e) => (e.end_time > m ? e.end_time : m), '00:00');
  const colores = coloresDelGrupo(evs, isDark);
  return (
    <>
      <div className={`flex shrink-0 items-start gap-3 ${movil ? 'px-5 pb-3' : 'px-4 pb-2.5 pt-3.5'}`}>
        <div className="min-w-0 flex-1">
          <p id={tituloId} className="font-heading text-base font-semibold leading-tight">{tituloDia(dia)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{evs.length} actividades · {fmtRangoHoras(inicio, fin)}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar"
          className="-mr-1.5 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a5df]"
          data-testid="agenda-group-close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2"
        style={{ maxHeight: movil ? '62vh' : 'min(420px, 60vh)' }}>
        {evs.map((ev, i) => (
          <button key={`${ev.id}-${i}`} ref={i === 0 ? primeraRef : undefined} type="button" onClick={() => onPick(ev)}
            className={`flex w-full items-stretch gap-3 rounded-xl px-2.5 text-left transition-colors hover:bg-muted/70 focus-visible:bg-muted/70 focus-visible:outline-none ${movil ? 'py-3.5' : 'py-2.5'}`}
            data-testid="agenda-group-row">
            <span className="w-1 shrink-0 rounded-full" style={{ background: colores[i] }} />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-snug break-words">{ev.title}</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">{fmtRangoHoras(ev.start_time, ev.end_time)}</span>
              <span className="mt-1.5 flex min-w-0">{ev.owner_name
                ? <span className="truncate text-xs text-muted-foreground">{ev.owner_name}</span>
                : <Participantes ev={ev} />}</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 self-center text-muted-foreground" />
          </button>
        ))}
      </div>
      {onNuevo && (
        <div className={`shrink-0 border-t ${movil ? 'px-5 pt-3' : 'px-3 py-3'}`}>
          <button type="button" onClick={() => onNuevo(ymd(dia))}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-sm font-medium text-muted-foreground hover:border-[#00a5df] hover:text-[#00a5df] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a5df]"
            data-testid="agenda-group-new">
            <Plus className="h-4 w-4" /> Nueva actividad este día
          </button>
        </div>
      )}
    </>
  );
}

const ANCHO_PANEL = 340;
const MARGEN = 12;

/* Panel de un grupo de actividades que se cruzan.
   PC: tarjeta flotante junto al bloque (derecha; si no cabe, izquierda; si
   tampoco, centrada), sin fondo oscuro. Se cierra con ×, clic fuera, Escape,
   scroll o al cambiar el tamaño de la ventana.
   Celular: hoja inferior con fondo oscuro; se cierra con ×, el fondo,
   deslizándola hacia abajo o con el botón atrás del teléfono. */
function PanelGrupo({ grupo, isDark, onClose, onPick, onNuevo }) {
  const movil = useEsMovil();
  const controles = useDragControls();
  const panelRef = React.useRef(null);
  const primeraRef = React.useRef(null);
  const tituloId = React.useId();
  const [pos, setPos] = React.useState(null);
  const ancla = grupo?.ancla;

  // Al cerrar, el foco vuelve al bloque que lo abrió.
  const cerrar = React.useCallback(() => {
    onClose();
    if (ancla?.isConnected) setTimeout(() => ancla.focus({ preventScroll: true }), 0);
  }, [onClose, ancla]);

  // Posición en PC (antes de pintar, para que no "salte").
  React.useLayoutEffect(() => {
    if (!grupo || movil || !ancla) { setPos(null); return; }
    const r = ancla.getBoundingClientRect();
    const vw = window.innerWidth; const vh = window.innerHeight;
    const alto = panelRef.current?.offsetHeight || 300;
    const ancho = Math.min(ANCHO_PANEL, vw - MARGEN * 2);
    let left;
    if (r.right + 8 + ancho <= vw - MARGEN) left = r.right + 8;
    else if (r.left - 8 - ancho >= MARGEN) left = r.left - 8 - ancho;
    else left = (vw - ancho) / 2;
    let top = left === (vw - ancho) / 2 ? (vh - alto) / 2 : r.top;
    top = Math.max(MARGEN, Math.min(top, vh - alto - MARGEN));
    setPos({ left, top, ancho });
  }, [grupo, movil, ancla]);

  // Foco a la primera actividad al abrir.
  React.useEffect(() => {
    if (!grupo) return undefined;
    const t = setTimeout(() => primeraRef.current?.focus({ preventScroll: true }), 60);
    return () => clearTimeout(t);
  }, [grupo]);

  // Escape (ambos), y en PC: clic fuera, scroll y cambio de tamaño.
  React.useEffect(() => {
    if (!grupo) return undefined;
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } };
    window.addEventListener('keydown', esc);
    if (movil) return () => window.removeEventListener('keydown', esc);
    const fuera = (e) => {
      if (panelRef.current?.contains(e.target) || ancla?.contains(e.target)) return;
      onClose();
    };
    const scroll = (e) => { if (!panelRef.current?.contains(e.target)) onClose(); };
    const resize = () => onClose();
    document.addEventListener('pointerdown', fuera, true);
    window.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('keydown', esc);
      document.removeEventListener('pointerdown', fuera, true);
      window.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', resize);
    };
  }, [grupo, movil, ancla, cerrar, onClose]);

  // Celular: el botón atrás del teléfono cierra la hoja.
  React.useEffect(() => {
    if (!grupo || !movil) return undefined;
    window.history.pushState({ ...(window.history.state || {}), hojaGrupo: true }, '');
    const atras = () => onClose();
    window.addEventListener('popstate', atras);
    return () => {
      window.removeEventListener('popstate', atras);
      // cerrada por otro medio: quita la entrada que agregamos
      if (window.history.state?.hojaGrupo) window.history.back();
    };
  }, [grupo, movil, onClose]);

  const elegir = (ev) => { onClose(); onPick(ev); };
  const nuevo = onNuevo ? (ds) => { onClose(); onNuevo(ds); } : null;
  const props = { grupo, isDark, onClose: cerrar, onPick: elegir, onNuevo: nuevo, movil, primeraRef, tituloId };

  return createPortal(
    <AnimatePresence>
      {grupo && (movil ? (
        <motion.div key="hoja" className="fixed inset-0 z-50" exit={{ opacity: 1 }}>
          <motion.div className="absolute inset-0 bg-black/50" onClick={cerrar}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} />
          <motion.div ref={panelRef}
            role="dialog" aria-modal="true" aria-labelledby={tituloId}
            className="absolute inset-x-0 bottom-0 flex flex-col rounded-t-[22px] border-t bg-card shadow-2xl"
            style={{ paddingBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
            initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
            transition={{ type: 'tween', duration: 0.25, ease: 'easeOut' }}
            drag="y" dragListener={false} dragControls={controles}
            dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.8 }}
            onDragEnd={(e, info) => { if (info.offset.y > 80 || info.velocity.y > 500) cerrar(); }}
            data-testid="agenda-group-sheet">
            {/* barra para arrastrar hacia abajo */}
            <div className="shrink-0 cursor-grab touch-none pb-2 pt-2.5" onPointerDown={(e) => controles.start(e)}>
              <div className="mx-auto h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            </div>
            <ContenidoGrupo {...props} />
          </motion.div>
        </motion.div>
      ) : (
        <motion.div key="panel" ref={panelRef}
          role="dialog" aria-modal="true" aria-labelledby={tituloId}
          className="fixed z-50 flex flex-col rounded-[16px] border bg-card shadow-[0_12px_40px_-8px_rgba(15,23,42,0.28)]"
          style={{ left: pos?.left ?? -9999, top: pos?.top ?? 0, width: pos?.ancho ?? ANCHO_PANEL, transformOrigin: 'top left' }}
          initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
          data-testid="agenda-group-sheet">
          <ContenidoGrupo {...props} />
        </motion.div>
      ))}
    </AnimatePresence>,
    document.body,
  );
}

// Bloques de un día: sueltos a todo el ancho, grupos como un solo bloque.
// ladoALadoDe2: en la vista Día, un grupo de exactamente 2 va lado a lado.
function BloquesDelDia({ evs, dia, isDark, onEventClick, onAbrirGrupo, grupoAbierto, draggable, onDragStart, onDragEnd, ladoALadoDe2 = false }) {
  return gruposDelDia(evs).map((g) => {
    if (g.length === 1 || (ladoALadoDe2 && g.length === 2)) {
      return g.map((ev, i) => (
        <EventBlock key={ev.id} ev={ev} isDark={isDark} onClick={onEventClick} col={i} totalCols={g.length} grande={ladoALadoDe2}
          draggable={draggable} onDragStart={onDragStart} onDragEnd={onDragEnd} />
      ));
    }
    const clave = `${ymd(dia)}|${g.map((e) => e.id).join('|')}`;
    return <BloqueGrupo key={clave} evs={g} isDark={isDark} abierto={grupoAbierto === clave}
      onClick={(ancla) => onAbrirGrupo({ dia, evs: g, ancla, clave })} />;
  });
}

/* ── Actividades de VARIOS DÍAS ────────────────────────────────────────────
   Se dibujan como UNA barra continua que cruza los días (arriba de la
   cuadrícula de horas en Semana/Día, arriba de las actividades en Mes). Si la
   actividad sigue en otra semana, en cada semana se ve su tramo: así se "parte
   en dos barras". Los extremos que continúan fuera de la fila van rectos. */
export const esVariosDias = (a) => !!a.end_date && a.end_date !== a.date;
// Actividad que se repite (serie con RRULE, repetición editada aparte o serie
// vieja de un registro por fecha)
export const seRepite = (a) => !!(a.rrule || a.serie_madre || a.series_id);
const IconoRepite = () => <span className="font-normal opacity-70" aria-label="Se repite" title="Se repite">↻ </span>;
// ¿La actividad ocupa el día `ds` (YYYY-MM-DD)? Incluye cada día de las de varios días.
export const ocupaDia = (a, ds) => (esVariosDias(a) ? a.date <= ds && ds <= a.end_date : a.date === ds);
const LANE_H = 22; // alto de cada carril de barras (px)
const MES_CORTO_CAL = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// "20 – 22 oct" / "30 sep – 2 oct"
export function rangoCortoCal(a) {
  const [y0, m0, d0] = a.date.split('-').map(Number);
  const [y1, m1, d1] = (a.end_date || a.date).split('-').map(Number);
  const izq = y0 === y1 && m0 === m1 ? `${d0}` : `${d0} ${MES_CORTO_CAL[m0 - 1]}`;
  return `${izq} – ${d1} ${MES_CORTO_CAL[m1 - 1]}`;
}

// Tramos de las actividades de varios días dentro de una fila de días visibles
// (["2026-10-19", …]), con su carril asignado para que no se encimen.
function tramosDeFila(activities, diasFila) {
  const segs = [];
  activities.filter(esVariosDias).forEach((ev) => {
    const i0 = diasFila.findIndex((d) => d >= ev.date);
    let i1 = -1;
    for (let i = diasFila.length - 1; i >= 0; i -= 1) if (diasFila[i] <= ev.end_date) { i1 = i; break; }
    if (i0 === -1 || i1 === -1 || i0 > i1) return;
    segs.push({ ev, i0, i1, abreIzq: ev.date < diasFila[i0], abreDer: ev.end_date > diasFila[i1] });
  });
  segs.sort((a, b) => a.i0 - b.i0 || (b.i1 - b.i0) - (a.i1 - a.i0));
  const finCarril = [];
  segs.forEach((s) => {
    let l = finCarril.findIndex((fin) => fin < s.i0);
    if (l === -1) { l = finCarril.length; finCarril.push(s.i1); } else finCarril[l] = s.i1;
    s.lane = l;
  });
  return { segs, carriles: finCarril.length };
}

function BarraVariosDias({ seg, isDark, onClick, style }) {
  const { ev } = seg;
  const { solid, tint, texto } = evStyle(ev, isDark);
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick?.(ev); }}
      title={`${ev.title} · ${rangoCortoCal(ev)} · ${fmtRangoHoras(ev.start_time, ev.end_time)}`}
      className={`absolute flex items-center gap-1 overflow-hidden border px-1.5 text-left text-[11px] sm:text-[10px] font-semibold leading-none shadow-xs hover:shadow-card pointer-events-auto ${
        seg.abreIzq ? 'rounded-l-none' : 'rounded-l-md'} ${seg.abreDer ? 'rounded-r-none' : 'rounded-r-md'}`}
      style={{ ...style, height: LANE_H - 4, background: tint, borderColor: solid, color: texto, borderStyle: ev.pending ? 'dashed' : 'solid' }}
      data-testid="calendar-multiday-bar">
      {seg.abreIzq && <span className="opacity-60">‹</span>}
      <span className="truncate">{seRepite(ev) && <IconoRepite />}{ev.title}</span>
      <span className="shrink-0 font-normal opacity-70">{rangoCortoCal(ev)}</span>
      {ev.owner_name && <span className="truncate font-medium opacity-70">· {ev.owner_name}</span>}
      {seg.abreDer && <span className="ml-auto opacity-60">›</span>}
    </button>
  );
}

// Hora del riel en el teléfono, corta y en el formato que eligió la persona.
const horaRiel = (h) => {
  const t = fmtHora(`${String(h).padStart(2, '0')}:00`);
  return t.includes('m') ? `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}` : t;
};

function TimeRail({ offset = 0, top = 34 }) {
  const hours = [];
  for (let h = START_HOUR; h <= END_HOUR; h++) hours.push(h);
  return (
    <div className="w-9 sm:w-12 shrink-0" style={{ paddingTop: top + offset }}>
      {hours.map((h) => (
        <div key={h} style={{ height: HOUR_H }} className="relative">
          <span className="absolute -top-2 right-1 text-xs font-medium leading-4 tabular-nums text-muted-foreground sm:hidden">{horaRiel(h)}</span>
          <span className="absolute -top-2 right-2 hidden text-[10px] text-muted-foreground sm:inline">{fmtHora(`${String(h).padStart(2, '0')}:00`, { corto: true })}</span>
        </div>
      ))}
    </div>
  );
}

// Thin draggable divider placed between two day columns. Dragging it left/right
// shrinks one neighbor and grows the other; double-click resets both to an
// even split of their combined width.
function ColumnResizeHandle({ onResizeStart, onResetPair }) {
  return (
    <div
      onMouseDown={onResizeStart}
      onDoubleClick={onResetPair}
      role="separator"
      aria-orientation="vertical"
      title="Arrastra para ajustar el ancho \u00b7 doble clic para restablecer"
      className="absolute top-0 right-0 translate-x-1/2 w-3 h-full cursor-col-resize z-20 group hidden sm:block"
      style={{ touchAction: 'none' }}
    >
      <div className="mx-auto h-full w-[2px] rounded-full bg-transparent group-hover:bg-primary/60 transition-colors" />
    </div>
  );
}

// Manages the manually-adjustable widths (in %) of the visible day columns in
// WeekView. `numCols` can change (e.g. Sunday appearing/disappearing between
// October/November and other months), so widths reset to an even split
// whenever the column count changes.
function useResizableColumns(gridRef, numCols) {
  const [colWidths, setColWidths] = React.useState(() => Array(numCols).fill(100 / numCols));
  const dragState = React.useRef(null); // { index, startX, startWidths }

  // Reset to an even split whenever the number of visible columns changes,
  // so we never keep stale widths for a column that no longer exists.
  React.useEffect(() => {
    setColWidths(Array(numCols).fill(100 / numCols));
  }, [numCols]);

  const handleResizeMove = React.useCallback((e) => {
    const st = dragState.current;
    if (!st || !gridRef.current) return;
    const containerWidth = gridRef.current.getBoundingClientRect().width;
    if (!containerWidth) return;
    const deltaPct = ((e.clientX - st.startX) / containerWidth) * 100;
    const left = st.index;
    const right = st.index + 1;
    let newLeft = st.startWidths[left] + deltaPct;
    let newRight = st.startWidths[right] - deltaPct;
    if (newLeft < MIN_COL_PCT) { newRight -= (MIN_COL_PCT - newLeft); newLeft = MIN_COL_PCT; }
    if (newRight < MIN_COL_PCT) { newLeft -= (MIN_COL_PCT - newRight); newRight = MIN_COL_PCT; }
    setColWidths((prev) => {
      const next = [...prev];
      next[left] = newLeft;
      next[right] = newRight;
      return next;
    });
  }, [gridRef]);

  const handleResizeEnd = React.useCallback(() => {
    dragState.current = null;
    window.removeEventListener('mousemove', handleResizeMove);
    window.removeEventListener('mouseup', handleResizeEnd);
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  }, [handleResizeMove]);

  const startResize = React.useCallback((index) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragState.current = { index, startX: e.clientX, startWidths: colWidths };
    window.addEventListener('mousemove', handleResizeMove);
    window.addEventListener('mouseup', handleResizeEnd);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [colWidths, handleResizeMove, handleResizeEnd]);

  const resetPair = React.useCallback((index) => (e) => {
    e.stopPropagation();
    setColWidths((prev) => {
      const next = [...prev];
      const sum = next[index] + next[index + 1];
      next[index] = sum / 2;
      next[index + 1] = sum / 2;
      return next;
    });
  }, []);

  const resetAll = React.useCallback(
    () => setColWidths(Array(numCols).fill(100 / numCols)),
    [numCols]
  );

  // Safety cleanup if the component unmounts mid-drag.
  React.useEffect(() => () => {
    window.removeEventListener('mousemove', handleResizeMove);
    window.removeEventListener('mouseup', handleResizeEnd);
  }, [handleResizeMove, handleResizeEnd]);

  return { colWidths, startResize, resetPair, resetAll };
}

export const WeekView = React.forwardRef(function WeekView({ anchor, activities, onEventClick, onSlotClick, onEventMove, onNuevoEnDia, tareas = [], onTareaClick, onElegirDia }, ref) {
  const { isDark } = useTheme();
  const [dragEv, setDragEv] = React.useState(null);
  const [grupo, setGrupo] = React.useState(null); // { dia, evs } de la hoja abierta
  const cerrarGrupo = React.useCallback(() => setGrupo(null), []);
  const gridRef = React.useRef(null);

  const start = startOfWeek(anchor);
  const allDays = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  // Domingo (índice 6): se muestra si isSundayVisibleMonth lo permite (hoy, todos los meses).
  const showSunday = isSundayVisibleMonth(allDays[6]);
  const days = showSunday ? allDays : allDays.slice(0, 6);

  const { colWidths, startResize, resetPair, resetAll } = useResizableColumns(gridRef, days.length);

  // Let the parent toolbar (Hoy / Día / Semana / Mes) trigger the column reset,
  // e.g. <WeekView ref={weekViewRef} .../> then weekViewRef.current.resetColumns().
  React.useImperativeHandle(ref, () => ({ resetColumns: resetAll }), [resetAll]);

  const todayStr = ymd(new Date());
  const railHours = END_HOUR - START_HOUR + 1;
  // banda de "todo el día" (tareas): misma altura en todas las columnas para
  // que las cuadrículas de horas queden alineadas.
  const maxTareas = Math.max(0, ...days.map((d) => tareasDeDia(tareas, ymd(d)).length));
  const bandaH = maxTareas > 0 ? maxTareas * CHIP_TAREA_H + 4 : 0;

  // Teléfono: caben lunes a viernes; sábado y domingo se ven deslizando de lado.
  // Si el día elegido (o hoy) cae en fin de semana, se desliza solo hasta él.
  const scrollRef = React.useRef(null);
  const diaVisible = ymd(onElegirDia ? anchor : new Date());
  React.useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const idx = days.findIndex((d) => ymd(d) === diaVisible);
    el.scrollLeft = idx >= 5 ? el.scrollWidth : 0;
  }, [diaVisible, days.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex">
      <TimeRail offset={bandaH} top={44} />
      <div ref={scrollRef} className="flex-1 min-w-0 overflow-x-auto no-scrollbar snap-x sm:snap-none" data-testid="semana-scroll">
      <div
        ref={gridRef}
        className="relative grid min-w-[var(--ancho-movil)] sm:min-w-[640px]"
        style={{ gridTemplateColumns: colWidths.map((w) => `${w}%`).join(' '), '--ancho-movil': `${days.length * 20}%` }}
      >
        {days.map((day, i) => {
          const ds = ymd(day);
          const dayEvents = activities.filter((a) => ocupaDia(a, ds));
          const isToday = ds === todayStr;
          // día elegido (el de la fecha de la Agenda): número relleno y su columna celeste
          const elegido = !!onElegirDia && ds === ymd(anchor);
          const pasado = ds < todayStr;
          return (
            <div key={ds} className={`relative border-l first:border-l-0 ${elegido ? 'bg-[rgba(0,165,223,0.07)]' : ''}`}>
              <button type="button" onClick={() => onElegirDia?.(day)} disabled={!onElegirDia}
                className="h-[44px] w-full flex flex-col items-center justify-center gap-0.5 sticky top-0 disabled:cursor-default" data-testid="semana-dia">
                <span className={`text-xs sm:text-[10px] font-semibold uppercase ${isToday ? 'text-[#b45309] dark:text-[#f5b56b]' : 'text-muted-foreground'}`}>{isToday ? 'Hoy' : DIAS_CORTO[day.getDay()]}</span>
                <span className={`grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold ${
                  elegido || (isToday && !onElegirDia) ? 'bg-[#1e395e] text-white dark:bg-[#3cbef6] dark:text-[#0a1220]'
                    : isToday ? 'ring-2 ring-[#00a5df] text-[#0077a8] dark:text-[#3cbef6]'
                      : pasado ? 'text-muted-foreground' : 'text-foreground'}`}>{day.getDate()}</span>
              </button>
              {bandaH > 0 && (
                <div className="space-y-0.5 border-b px-0.5 py-0.5" style={{ height: bandaH }}>
                  {tareasDeDia(tareas, ds).map((t) => <ChipTarea key={t.id} t={t} onClick={onTareaClick} />)}
                </div>
              )}
              <div className="relative" style={{ height: railHours * HOUR_H }}
                onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSlotClick?.(ds, timeFromOffset(e.clientY - r.top)); }}
                onDragOver={(e) => { if (dragEv) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }}
                onDrop={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); if (dragEv) { onEventMove?.(dragEv, ds, timeFromOffset(e.clientY - r.top)); setDragEv(null); } }}>
                {Array.from({ length: railHours }).map((_, hi) => (
                  <div key={hi} style={{ height: HOUR_H }} className="border-t border-dashed border-border/60" />
                ))}
                <BloquesDelDia evs={dayEvents} dia={day} isDark={isDark} onEventClick={onEventClick} onAbrirGrupo={setGrupo} grupoAbierto={grupo?.clave}
                  draggable={!!onEventMove} onDragStart={setDragEv} onDragEnd={() => setDragEv(null)} />
              </div>
              {i < days.length - 1 && (
                <ColumnResizeHandle onResizeStart={startResize(i)} onResetPair={resetPair(i)} />
              )}
            </div>
          );
        })}
      </div>
      </div>
      <PanelGrupo grupo={grupo} isDark={isDark} onClose={cerrarGrupo} onPick={(ev) => onEventClick?.(ev)} onNuevo={onNuevoEnDia} />
    </div>
  );
});

// Inicio le agrega al día: avisos de todo el día (vacaciones del equipo), lo
// que vence a una hora (línea roja punteada) y la línea de la hora actual.
function ChipDia({ c }) {
  const { isDark } = useTheme();
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); c.onClick?.(); }} title={c.texto}
      className="flex w-full items-center gap-1 overflow-hidden rounded-md border px-1 text-left font-semibold leading-none"
      style={{ height: CHIP_TAREA_H - 2, background: `${c.color}22`, borderColor: c.color, color: colorTexto(c.color, isDark) }} data-testid="calendar-chip-dia">
      {c.icono && <c.icono className="h-3 w-3 shrink-0" />}
      <span className="truncate text-[11px] sm:text-[10px]">{c.texto}</span>
    </button>
  );
}

const minDe = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const topDe = (hhmm) => ((Math.min(Math.max(minDe(hhmm), START_HOUR * 60), END_HOUR * 60 + 59) - START_HOUR * 60) / 60) * HOUR_H;

function LineaVence({ v }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); v.onClick?.(); }} title={`${fmtHora(v.hora)} · ${v.texto}`}
      className="absolute inset-x-1 z-20 flex -translate-y-1/2 items-center gap-1.5 text-left" style={{ top: topDe(v.hora) }} data-testid="calendar-vence">
      <span className="min-w-0 truncate rounded-full bg-[rgba(220,38,38,0.1)] px-2 py-0.5 text-[11px] font-semibold text-[#dc2626]">{fmtHora(v.hora)} · {v.texto}</span>
      <span className="flex-1 border-t-2 border-dashed border-[#dc2626]" />
    </button>
  );
}

function LineaAhora() {
  const [ahora, setAhora] = React.useState(() => new Date());
  React.useEffect(() => { const t = setInterval(() => setAhora(new Date()), 60000); return () => clearInterval(t); }, []);
  const hhmm = `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
  if (minDe(hhmm) < START_HOUR * 60 || minDe(hhmm) > END_HOUR * 60 + 59) return null;
  return (
    <div className="pointer-events-none absolute -left-1.5 right-0 z-30 border-t-2 border-[#ec9032]" style={{ top: topDe(hhmm) }} data-testid="calendar-ahora">
      <span className="absolute -left-0 -top-[6px] h-2.5 w-2.5 rounded-full bg-[#ec9032]" />
      <span className="absolute right-2 -top-[10px] rounded-full bg-[#c2410c] px-2 py-px text-[11px] sm:text-[10px] font-semibold text-white">Ahora {fmtHora(hhmm)}</span>
    </div>
  );
}

export function DayView({ anchor, activities, onEventClick, onSlotClick, onEventMove, onNuevoEnDia, tareas = [], onTareaClick, extrasDia = [], vencimientos = [], marcarAhora = false }) {
  const { isDark } = useTheme();
  const [dragEv, setDragEv] = React.useState(null);
  const [grupo, setGrupo] = React.useState(null);
  const cerrarGrupo = React.useCallback(() => setGrupo(null), []);
  const ds = ymd(anchor);
  const dayEvents = activities.filter((a) => ocupaDia(a, ds));
  const railHours = END_HOUR - START_HOUR + 1;
  const tareasDia = tareasDeDia(tareas, ds);
  const chips = tareasDia.length + extrasDia.length;
  const bandaH = chips ? chips * CHIP_TAREA_H + 4 : 0;
  return (
    <div className="flex">
      <TimeRail offset={bandaH} />
      <div className="flex-1 min-w-0">
        <div className="h-[34px]" />
        {bandaH > 0 && (
          <div className="space-y-0.5 border-b px-0.5 py-0.5" style={{ height: bandaH }}>
            {extrasDia.map((c) => <ChipDia key={c.id} c={c} />)}
            {tareasDia.map((t) => <ChipTarea key={t.id} t={t} onClick={onTareaClick} />)}
          </div>
        )}
        <div className="relative" style={{ height: railHours * HOUR_H }}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onSlotClick?.(ds, timeFromOffset(e.clientY - r.top)); }}
          onDragOver={(e) => { if (dragEv) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }}
          onDrop={(e) => { e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); if (dragEv) { onEventMove?.(dragEv, ds, timeFromOffset(e.clientY - r.top)); setDragEv(null); } }}>
          {Array.from({ length: railHours }).map((_, i) => (
            <div key={i} style={{ height: HOUR_H }} className="border-t border-dashed border-border/60" />
          ))}
          <BloquesDelDia evs={dayEvents} dia={anchor} isDark={isDark} onEventClick={onEventClick} onAbrirGrupo={setGrupo} grupoAbierto={grupo?.clave} ladoALadoDe2
            draggable={!!onEventMove} onDragStart={setDragEv} onDragEnd={() => setDragEv(null)} />
          {dayEvents.length === 0 && (
            <div className="pointer-events-none absolute inset-x-0 z-10 flex flex-col items-center gap-2.5" style={{ top: HOUR_H * 2 + 6 }}>
              <span className="rounded-full bg-card px-3 text-sm text-muted-foreground">No hay actividades este día</span>
              {onNuevoEnDia && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onNuevoEnDia(ds); }} data-testid="dia-vacio-crear"
                  className="pointer-events-auto inline-flex h-11 items-center gap-1.5 rounded-xl border bg-card px-4 text-sm font-semibold text-[#1e395e] shadow-sm hover:bg-muted dark:text-[#3cbef6]">
                  <Plus className="h-4 w-4" />Crear actividad
                </button>
              )}
            </div>
          )}
          {vencimientos.map((v) => <LineaVence key={v.id} v={v} />)}
          {marcarAhora && ds === ymd(new Date()) && <LineaAhora />}
        </div>
      </div>
      <PanelGrupo grupo={grupo} isDark={isDark} onClose={cerrarGrupo} onPick={(ev) => onEventClick?.(ev)} onNuevo={onNuevoEnDia} />
    </div>
  );
}

// onVerDia: en el teléfono cada día muestra puntitos y la cantidad (el texto no
// cabe) y al tocarlo abre ese día.
export function MonthView({ anchor, activities, onEventClick, onSlotClick, onEventMove, tareas = [], onTareaClick, onVerDia }) {
  const { isDark } = useTheme();
  const resumido = useEsMovil() && !!onVerDia;
  const [dragEv, setDragEv] = React.useState(null);
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const gridStart = startOfWeek(first);
  // Domingo según isSundayVisibleMonth (hoy, todos los meses); si se apaga, el mes se
  // arma con semanas de 6 días (lunes-sábado).
  const showSunday = isSundayVisibleMonth(anchor);
  const WEEKS = 6;
  const weeks = Array.from({ length: WEEKS }, (_, w) => {
    const weekDays = Array.from({ length: 7 }, (_, d) => addDays(gridStart, w * 7 + d));
    return showSunday ? weekDays : weekDays.slice(0, 6);
  });
  const nCols = showSunday ? 7 : 6;
  const GAP = 6; // gap-1.5
  // posición de una barra que va de la columna i0 a la i1, contando el gap
  const posBarra = (i0, i1) => ({
    left: `calc((100% - ${(nCols - 1) * GAP}px) / ${nCols} * ${i0} + ${i0 * GAP}px + 3px)`,
    width: `calc((100% - ${(nCols - 1) * GAP}px) / ${nCols} * ${i1 - i0 + 1} + ${(i1 - i0) * GAP}px - 6px)`,
  });
  const headers = showSunday
    ? ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM']
    : ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
  const gridColsClass = showSunday ? 'grid-cols-7' : 'grid-cols-6';
  const todayStr = ymd(new Date());
  return (
    <div>
      <div className={`grid ${gridColsClass} mb-2`}>
        {headers.map((d) => (
          <div key={d} className="text-center text-[11px] font-semibold text-muted-foreground py-1">{d}</div>
        ))}
      </div>
      <div className="space-y-1.5">
        {weeks.map((weekDays) => {
          const diasFila = weekDays.map(ymd);
          const { segs, carriles } = tramosDeFila(activities, diasFila);
          const franja = carriles * LANE_H;
          return (
          <div key={diasFila[0]} className={`relative grid ${gridColsClass} gap-1.5`}>
            {/* barras de varios días de esta semana, debajo del número del día */}
            {franja > 0 && (
              <div className="absolute inset-x-0 z-10 pointer-events-none" style={{ top: 32, height: franja }}>
                {segs.map((s) => (
                  <BarraVariosDias key={`${s.ev.id}-${s.i0}`} seg={s} isDark={isDark} onClick={onEventClick}
                    style={{ top: s.lane * LANE_H, ...posBarra(s.i0, s.i1) }} />
                ))}
              </div>
            )}
            {weekDays.map((day) => {
          const ds = ymd(day);
          const dayEvents = activities.filter((a) => a.date === ds && !esVariosDias(a)).sort((a, b) => a.start_time.localeCompare(b.start_time));
          const inMonth = day.getMonth() === anchor.getMonth();
          const isToday = ds === todayStr;
          const tareasDia = tareasDeDia(tareas, ds);
          if (resumido) {
            const colores = [...tareasDia.map((t) => (t.estado === 'cerrada' ? '#94a3b8' : t.vencida ? '#dc2626' : '#ec9032')), ...dayEvents.map((ev) => evStyle(ev, isDark).solid)];
            const total = activities.filter((a) => ocupaDia(a, ds)).length + tareasDia.length;
            return (
              <button key={ds} type="button" onClick={() => onVerDia(day)} data-testid="mes-dia"
                aria-label={`${DIAS[day.getDay()]} ${day.getDate()}, ${total ? `${total} en la agenda` : 'libre'}`}
                className={`flex min-h-[68px] flex-col items-center rounded-[14px] border p-1.5 ${inMonth ? 'bg-card' : 'bg-muted/30'}`}>
                <span className={`grid h-7 w-7 place-items-center rounded-full text-sm font-medium ${isToday ? 'bg-[#1e395e] text-white dark:bg-[#3cbef6] dark:text-[#0a1220]' : inMonth ? 'text-foreground' : 'text-muted-foreground'}`}>{day.getDate()}</span>
                <span className="flex flex-col items-center" style={{ paddingTop: franja }}>
                  {colores.length > 0 && (
                    <>
                      <span className="mt-1 flex gap-[3px]">{colores.slice(0, 3).map((c, i) => <i key={i} className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />)}</span>
                      {colores.length > 3 && <span className="mt-0.5 text-[11px] font-medium leading-none text-muted-foreground">{colores.length}</span>}
                    </>
                  )}
                </span>
              </button>
            );
          }
          return (
            <div key={ds} onClick={() => onSlotClick?.(ds)}
              onDragOver={(e) => { if (dragEv) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }}
              onDrop={(e) => { e.preventDefault(); if (dragEv) { onEventMove?.(dragEv, ds, dragEv.start_time); setDragEv(null); } }}
              className={`min-h-[104px] rounded-[14px] border p-1.5 cursor-pointer transition-shadow hover:shadow-card ${inMonth ? 'bg-card' : 'bg-muted/30'}`}>
              <div className="flex justify-end">
                <span className={`text-xs font-medium grid place-items-center h-6 w-6 rounded-full ${isToday ? 'bg-[#1e395e] text-white' : inMonth ? 'text-foreground' : 'text-muted-foreground'}`}>{day.getDate()}</span>
              </div>
              {/* espacio reservado para las barras de varios días de la semana */}
              <div className="space-y-1 mt-0.5" style={{ paddingTop: franja }}>
                {tareasDeDia(tareas, ds).map((t) => <ChipTarea key={t.id} t={t} onClick={onTareaClick} />)}
                {dayEvents.slice(0, 3).map((ev) => {
                  const { solid, tint, texto } = evStyle(ev, isDark);
                  return (
                    <button key={ev.id}
                      draggable={!!onEventMove && !ev.mant}
                      onDragStart={(e) => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; setDragEv(ev); }}
                      onDragEnd={() => setDragEv(null)}
                      onClick={(e) => { e.stopPropagation(); onEventClick?.(ev); }}
                      className={`w-full flex items-center gap-1 rounded-md px-1.5 py-0.5 text-left hover:opacity-90 ${onEventMove ? 'cursor-grab active:cursor-grabbing' : ''}`} style={{ background: tint, border: ev.pending ? `1px dashed ${solid}` : 'none' }}>
                      <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: solid }} />
                      <span className="text-[10px] font-medium truncate" style={{ color: texto }}>{fmtHora(ev.start_time)} {ev.mant && <IconoMant />}{seRepite(ev) && <IconoRepite />}{ev.title}</span>
                    </button>
                  );
                })}
                {dayEvents.length > 3 && <p className="text-[10px] text-muted-foreground px-1.5">+{dayEvents.length - 3} más</p>}
              </div>
            </div>
          );
            })}
          </div>
          );
        })}
      </div>
    </div>
  );
}