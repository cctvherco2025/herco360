import React, { useEffect, useState } from 'react';
import { FileDown, FileText, Upload } from 'lucide-react';
import { alCambiarProgreso, progresoActual } from '@/lib/progreso';

const MB = 1024 * 1024;
const peso = (b) => (b >= MB ? `${(b / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

// Junta lo que va en camino en un solo aviso.
function resumir(lista) {
  const de = (t) => lista.filter((p) => p.tipo === t);
  const [subidas, pdfs, bajadas] = [de('subida'), de('pdf'), de('bajada')];
  const grupo = subidas.length ? subidas : pdfs.length ? pdfs : bajadas;
  if (!grupo.length) return null;
  const cargado = grupo.reduce((a, p) => a + p.cargado, 0);
  const total = grupo.every((p) => p.total) ? grupo.reduce((a, p) => a + p.total, 0) : 0;
  const pct = total ? Math.min(100, Math.floor((cargado / total) * 100)) : null;
  const bloquea = grupo.some((p) => p.bloquea);
  if (grupo === subidas) {
    if (pct === 100) return { Icono: Upload, titulo: 'Guardando…', detalle: 'Ya subió todo, falta que el servidor lo guarde', pct: null, bloquea };
    return { Icono: Upload, titulo: subidas.length > 1 ? `Subiendo ${subidas.length} archivos` : 'Subiendo archivos', detalle: total ? `${peso(cargado)} de ${peso(total)}` : 'Empezando…', pct: pct ?? 0, bloquea };
  }
  if (grupo === pdfs) {
    if (!total || pct === 100) return { Icono: FileText, titulo: 'Armando el PDF…', detalle: 'Un momento', pct: null };
    return { Icono: FileText, titulo: 'Preparando el PDF', detalle: `Foto ${cargado} de ${total}`, pct };
  }
  if (!cargado) return { Icono: FileDown, titulo: 'Preparando el archivo…', detalle: 'Un momento', pct: null };
  return { Icono: FileDown, titulo: 'Descargando', detalle: total ? `${peso(cargado)} de ${peso(total)}` : peso(cargado), pct };
}

function Tarjeta({ r, grande }) {
  const { Icono } = r;
  return (
    <div role="status" aria-live="polite" data-testid="progreso-archivos"
      className={`w-full rounded-2xl border bg-card text-card-foreground shadow-[0_12px_40px_rgba(20,42,71,0.28)] ${grande ? 'max-w-[340px] p-5' : 'max-w-[380px] p-3.5'}`}>
      <div className="flex items-center gap-3">
        <span className="h-10 w-10 rounded-xl grid place-items-center bg-[rgba(0,165,223,0.12)] text-[#00a5df] shrink-0"><Icono className="h-5 w-5" /></span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-tight">{r.titulo}</p>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">{r.detalle}</p>
        </div>
        {r.pct !== null && <span className="font-heading text-lg font-semibold tabular-nums" data-testid="progreso-porcentaje">{r.pct}%</span>}
      </div>
      <div className="mt-3 h-2 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={r.pct ?? undefined} aria-label={r.titulo}>
        {r.pct !== null
          ? <div className="h-full rounded-full bg-[#00a5df] transition-[width] duration-200" style={{ width: `${r.pct}%` }} />
          : <div className="h-full w-full rounded-full bg-[#00a5df] animate-pulse" />}
      </div>
      {grande && <p className="mt-3 text-xs text-muted-foreground text-center">No cierres esta página ni apagues la pantalla.</p>}
    </div>
  );
}

export default function ProgresoArchivos() {
  const [lista, setLista] = useState(progresoActual());
  const [visible, setVisible] = useState(false);
  useEffect(() => alCambiarProgreso(setLista), []);

  const hay = lista.length > 0;
  const bloquea = lista.some((p) => p.bloquea);
  // lo que termina en un instante no llega a parpadear; un envío grande sale ya
  useEffect(() => {
    if (!hay) { setVisible(false); return undefined; }
    const t = setTimeout(() => setVisible(true), 350);
    return () => clearTimeout(t);
  }, [hay]);

  // El navegador pregunta antes de salir a medio envío.
  useEffect(() => {
    if (!bloquea) return undefined;
    const alSalir = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', alSalir);
    return () => window.removeEventListener('beforeunload', alSalir);
  }, [bloquea]);

  const r = resumir(lista);
  if (!r || (!visible && !bloquea)) return null;
  if (r.bloquea) {
    return (
      <div className="fixed inset-0 z-[90] grid place-items-center bg-[#0b1b30]/55 px-5">
        <Tarjeta r={r} grande />
      </div>
    );
  }
  return (
    <div className="fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom,0px))] lg:bottom-6 z-[90] flex justify-center px-4 pointer-events-none">
      <Tarjeta r={r} />
    </div>
  );
}
