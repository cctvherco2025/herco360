import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, MapPin, Users as UsersIcon } from 'lucide-react';
import { DIAS, fmtHora, fmtRangoHoras, ymd } from '@/lib/time';
import { ROOM_STATES } from '@/lib/constants';
import useTono from '@/lib/useTono';

const VINO = '#712146'; // reunión fija de Dirección Comercial
const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// Los tramos de hoy (ocupados y libres) y lo que pasa en este momento.
function calcularDia(eventos, ahora) {
  const ocup = eventos.map((e) => ({ ...e, a: aMin(e.start_time), b: aMin(e.end_time) }))
    .filter((e) => e.b > e.a).sort((x, y) => x.a - y.a);
  // de 7 a 21, y más si hay algo antes o después
  const ini = Math.min(420, ...ocup.map((e) => Math.floor(e.a / 60) * 60));
  const fin = Math.max(1260, ...ocup.map((e) => Math.ceil(e.b / 60) * 60));
  const libres = [];
  let cur = ini;
  ocup.forEach((e) => { if (e.a > cur) libres.push({ a: cur, b: e.a }); cur = Math.max(cur, e.b); });
  if (cur < fin) libres.push({ a: cur, b: fin });

  const actual = ocup.find((e) => e.a <= ahora && ahora < e.b) || null;
  let hasta = null;
  if (actual) { hasta = actual.b; ocup.forEach((e) => { if (e.a <= hasta && e.b > hasta) hasta = e.b; }); }
  const sig = actual ? null : ocup.find((e) => e.a > ahora);
  // lo que todavía se puede reservar, desde la próxima media hora
  const desde = Math.ceil(ahora / 30) * 30;
  const huecos = libres.map((l) => ({ a: Math.max(l.a, desde), b: l.b })).filter((l) => l.b - l.a >= 30);
  return { ocup, actual, hasta, sig, huecos };
}

// Cómo está la sala ahora y qué horas quedan libres hoy.
// eventos: los del calendario; estado: null cargando, false si no se pudo consultar.
export default function SalaHoy({ room, eventos, estado, onReservar, onDetalle, onRefrescar, nota, tituloH1 = false }) {
  const tono = useTono();
  const [reloj, setReloj] = useState(() => new Date());
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => {
      setReloj(new Date());
      n += 1;
      if (n % 2 === 0 && !document.hidden) onRefrescar?.();
    }, 60000);
    return () => clearInterval(t);
  }, [onRefrescar]);

  const hoy = ymd(reloj);
  const ahora = reloj.getHours() * 60 + reloj.getMinutes();
  const d = calcularDia(eventos.filter((e) => e.date === hoy && e.status !== 'Cancelada' && e.status !== 'Finalizada'), ahora);
  const listo = estado === true;
  const color = !listo ? '#8a8b8b' : ROOM_STATES[d.actual ? 'Ocupada' : 'Disponible'].solid;
  const reservar = (h) => onReservar(hoy, { start_time: aHora(h.a), end_time: aHora(Math.min(h.a + 60, h.b)) });
  const faltan = d.ocup.filter((e) => e.a > ahora); // lo que sigue hoy
  const Titulo = tituloH1 ? 'h1' : 'h2';

  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
      className="mb-4 rounded-[18px] border bg-card p-4 shadow-card sm:p-5" data-testid="sala-hoy">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[rgba(0,165,223,0.12)]"><Building2 className="h-5 w-5 text-[#00a5df]" /></span>
          <div className="min-w-0">
            <Titulo className="font-heading text-base font-semibold sm:text-lg">{room?.name || 'Sala de Juntas Principal'}</Titulo>
            <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0" /> {room?.location || 'Edificio Corporativo HERCO'}</span>
              <span className="inline-flex items-center gap-1"><UsersIcon className="h-3.5 w-3.5 shrink-0" /> {room?.capacity || 12} personas</span>
            </p>
          </div>
        </div>
        <div className="min-w-0 border-t pt-3 sm:border-t-0 sm:pt-0 sm:text-right" aria-live="polite" data-testid="sala-estado">
          <p className="flex items-center gap-2 font-heading text-xl font-semibold sm:justify-end" style={{ color: tono(color) }}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
            {estado === null ? 'Consultando…' : !listo ? 'No se pudo consultar' : d.actual ? 'Ocupada ahora' : 'Libre ahora'}
          </p>
          {listo && (
            <p className="mt-0.5 text-sm text-muted-foreground">
              {d.actual
                ? <><span className="font-medium text-foreground">{d.actual.title}</span> · se libera a las {fmtHora(aHora(d.hasta))}</>
                : d.sig ? `Hasta las ${fmtHora(d.sig.start_time)}`
                  : 'Sin más reservas hoy'}
            </p>
          )}
        </div>
      </div>

      {listo && (
        <div className="mt-4 border-t pt-4">
          <p className="text-sm font-semibold">Hoy, {DIAS[reloj.getDay()]} {reloj.getDate()}</p>
          {faltan.length > 0 && (
            <div className="mt-2 divide-y rounded-xl border" data-testid="sala-faltan">
              {faltan.map((e) => (
                <button key={e.id} type="button" onClick={() => onDetalle(e)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.locked ? VINO : ROOM_STATES.Reservada.solid }} />
                  <span className="shrink-0 tabular-nums text-muted-foreground">{fmtRangoHoras(e.start_time, e.end_time)}</span>
                  <span className="min-w-0 truncate font-medium">{e.title}</span>
                </button>
              ))}
            </div>
          )}
          {d.huecos.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground max-sm:w-full">Horas libres, toca una para reservar:</span>
              {d.huecos.map((h) => (
                <button key={h.a} type="button" onClick={() => reservar(h)} data-testid="sala-hueco"
                  className="min-h-10 rounded-full border bg-card px-3.5 text-sm font-medium transition-colors hover:border-[#1e395e] dark:hover:border-[#3cbef6] sm:min-h-8 sm:px-3 sm:text-xs">
                  {fmtRangoHoras(aHora(h.a), aHora(h.b))}
                </button>
              ))}
            </div>
          ) : <p className="mt-2 text-xs text-muted-foreground">Para reservar, elige otro día en el calendario.</p>}
        </div>
      )}
      {nota && <p className="mt-3 text-xs text-muted-foreground">{nota}</p>}
    </motion.section>
  );
}

// Qué significa cada color del calendario.
export function LeyendaSala() {
  const items = [...['Reservada', 'Ocupada', 'Finalizada'].map((s) => [s, ROOM_STATES[s].solid]), ['Dirección Comercial', VINO]];
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5" data-testid="sala-leyenda">
      {items.map(([t, c]) => <span key={t} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} /> {t}</span>)}
    </div>
  );
}
