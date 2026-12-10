import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Smile, Frown, Minus, Plus, Loader2, Search, Pencil, Trash2 } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { confirmar } from '@/components/ConfirmDialog';
import RegistroDialog from './RegistroDialog';
import { Selector, fechaCorta, mesTexto, ResultadoChip, fmtN, Campo } from './comunes';

const pct = (f, t) => (f + t ? `${((f * 100) / (f + t)).toFixed(2)} %` : '—');

function Contador({ value, onChange, color, testid }) {
  return (
    <div className="flex items-center gap-1.5">
      <Button type="button" size="icon" variant="outline" className="h-10 w-10 shrink-0" onClick={() => onChange(Math.max(0, (+value || 0) - 1))}><Minus className="h-4 w-4" /></Button>
      <Input type="number" inputMode="numeric" min={0} value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value, 10) || 0))}
        className="h-10 text-center font-semibold" style={{ color }} data-testid={testid} />
      <Button type="button" size="icon" variant="outline" className="h-10 w-10 shrink-0" onClick={() => onChange((+value || 0) + 1)}><Plus className="h-4 w-4" /></Button>
    </div>
  );
}

// Formulario de conteo (nuevo o para corregir uno ya cargado)
function ConteoForm({ meta, inicial, onGuardado, compacto }) {
  const [f, setF] = useState(() => inicial || { fecha: meta.hoy, sucursal: meta.ve_todas ? meta.sucursales[0].id : meta.mi_sucursal, felices: '', tristes: 0 });
  const [guardando, setGuardando] = useState(false);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const fel = +f.felices || 0; const tri = +f.tristes || 0;
  const nuevas = inicial ? tri - inicial.tristes : tri;

  const guardar = async () => {
    if (f.felices === '') { toast.error('Escribe cuántas caritas felices'); return; }
    setGuardando(true);
    try {
      const datos = { fecha: f.fecha, sucursal: f.sucursal, felices: fel, tristes: tri };
      if (inicial) await api.put(`/eccp/caritas/${inicial.id}`, datos);
      else await api.post('/eccp/caritas', datos);
      toast.success(inicial ? 'Conteo corregido' : `Conteo guardado${tri ? ` · ${tri} quejas por investigar` : ''}`);
      if (!inicial) setF((x) => ({ ...x, felices: '', tristes: 0 }));
      onGuardado?.();
    } catch (e) { toast.error(e?.response?.data?.detail || 'No se pudo guardar'); }
    finally { setGuardando(false); }
  };

  return (
    <div className="space-y-3">
      <div className={`grid gap-3 ${compacto ? 'grid-cols-2' : 'grid-cols-2'}`}>
        <Campo label="Fecha"><Input type="date" value={f.fecha} max={meta.hoy} disabled={!!inicial} onChange={(e) => set('fecha', e.target.value)} className="h-10" /></Campo>
        <Campo label="Sucursal">
          <Selector value={f.sucursal} onChange={(v) => set('sucursal', v)} disabled={!!inicial || !meta.ve_todas}>
            {meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </Selector>
        </Campo>
        <Campo label={<span className="inline-flex items-center gap-1"><Smile className="h-4 w-4 text-[#16a34a]" /> Felices</span>}>
          <Contador value={f.felices} onChange={(v) => set('felices', v)} color="#16a34a" testid="caritas-felices" />
        </Campo>
        <Campo label={<span className="inline-flex items-center gap-1"><Frown className="h-4 w-4 text-[#dc2626]" /> Tristes</span>}>
          <Contador value={f.tristes} onChange={(v) => set('tristes', v)} color="#dc2626" testid="caritas-tristes" />
        </Campo>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2">
        <span className="text-sm text-muted-foreground">% felicidad</span>
        <span className="font-heading text-lg font-semibold">{pct(fel, tri)}</span>
      </div>
      {nuevas > 0 && <p className="text-xs text-muted-foreground">Al guardar se crearán <b className="text-foreground">{nuevas}</b> quejas por investigar. Solo se permite un conteo por sucursal y día.</p>}
      {nuevas < 0 && <p className="text-xs text-muted-foreground">Se quitarán {-nuevas} quejas todavía sin investigar.</p>}
      <Button className="w-full rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" disabled={guardando} onClick={guardar} data-testid="caritas-guardar">
        {guardando && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} {inicial ? 'Guardar corrección' : 'Guardar conteo'}
      </Button>
    </div>
  );
}

// Las caritas tristes de un día: cada una se investiga como queja de la bitácora.
function DiaDialog({ dia, meta, onClose, onCambio }) {
  const [quejas, setQuejas] = useState([]);
  const [editar, setEditar] = useState(null);
  const cargar = useCallback(() => {
    if (!dia) return;
    api.get('/eccp/caritas/pendientes', { params: { sucursal: dia.sucursal, fecha: dia.fecha } }).then(({ data }) => setQuejas(data)).catch(() => {});
  }, [dia]);
  useEffect(() => { cargar(); }, [cargar]);
  return (
    <>
      <Dialog open={!!dia && !editar} onOpenChange={(v) => !v && onClose()}>
        <DialogContent className="max-w-lg rounded-2xl">
          <DialogHeader><DialogTitle>Caritas tristes · {dia?.nombre} · {fechaCorta(dia?.fecha)}</DialogTitle></DialogHeader>
          <div className="space-y-2 max-h-[60vh] overflow-y-auto">
            {quejas.map((q) => (
              <div key={q.id} className="flex items-center gap-3 rounded-xl border px-3 py-2.5">
                <span className="h-8 w-8 rounded-full bg-red-50 text-red-600 grid place-items-center text-sm font-semibold shrink-0">{q.carita_num}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm truncate">{q.resultado === 'pendiente' ? 'Sin investigar' : q.descripcion}</p>
                  {q.area && <p className="text-xs text-muted-foreground">{q.area}{q.hora ? ` · ${q.hora}` : ''}</p>}
                </div>
                <ResultadoChip r={q} meta={meta} />
                {meta.puede_registrar && <Button size="sm" variant={q.resultado === 'pendiente' ? 'default' : 'outline'} className={q.resultado === 'pendiente' ? 'bg-[#1e395e] text-white h-8' : 'h-8'}
                  onClick={() => setEditar(q)}>{q.resultado === 'pendiente' ? 'Investigar' : 'Editar'}</Button>}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <RegistroDialog open={!!editar} registro={editar} meta={meta} onOpenChange={(v) => !v && setEditar(null)}
        onGuardado={() => { setEditar(null); cargar(); onCambio(); }} />
    </>
  );
}

export default function CaritasTab({ meta }) {
  const [mes, setMes] = useState((meta.hoy || '').slice(0, 7));
  const [sucursal, setSucursal] = useState('');
  const [d, setD] = useState(null);
  const [dia, setDia] = useState(null);
  const [corregir, setCorregir] = useState(null);
  const [verTodas, setVerTodas] = useState(false);

  const cargar = useCallback(() => {
    api.get('/eccp/caritas', { params: { mes, ...(sucursal ? { sucursal } : {}) } }).then(({ data }) => setD(data)).catch(() => {});
  }, [mes, sucursal]);
  useEffect(() => { cargar(); }, [cargar]);

  const borrar = async (c) => {
    const ok = await confirmar({
      tipo: 'danger', titulo: '¿Eliminar conteo?',
      mensaje: <>Se quitará el conteo de <b>{fechaCorta(c.fecha)}</b> con sus quejas sin investigar.</>,
      textoConfirmar: 'Eliminar', textoCargando: 'Eliminando…', textoExito: 'Conteo eliminado',
      accion: () => api.delete(`/eccp/caritas/${c.id}`),
    });
    if (ok) cargar();
  };

  const totalInv = d ? Object.values(d.investigacion).reduce((a, b) => a + b, 0) - d.investigacion.pendiente : 0;
  const pendientes = d?.pendientes || [];
  const nombre = (id) => meta.sucursales.find((s) => s.id === id)?.nombre || id;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Satisfacción · {mesTexto(mes)}</p>
          <h2 className="font-heading text-xl font-semibold">Caritas y quejas</h2>
          <p className="text-sm text-muted-foreground">Cada carita triste del conteo diario abre una queja por investigar.</p>
        </div>
        <div className="flex gap-2 items-end">
          <div className="space-y-1"><label className="text-xs text-muted-foreground">Mes</label>
            <Input type="month" value={mes} max={(meta.hoy || '').slice(0, 7)} onChange={(e) => e.target.value && setMes(e.target.value)} className="h-10 w-[170px]" /></div>
          {meta.ve_todas && <div className="space-y-1 w-[160px]"><label className="text-xs text-muted-foreground">Sucursal</label>
            <Selector value={sucursal} onChange={setSucursal}><option value="">Todas</option>{meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</Selector></div>}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4">
        {meta.puede_registrar ? (
          <div className="rounded-[16px] bg-card border shadow-card p-4 h-fit">
            <p className="font-semibold mb-3">Cargar conteo del día</p>
            <ConteoForm meta={meta} onGuardado={cargar} />
          </div>
        ) : <div className="hidden lg:block" />}

        <div className="rounded-[16px] bg-card border shadow-card p-4">
          <div className="flex items-center justify-between mb-3">
            <p className="font-semibold">Quejas por investigar</p>
            <span className="text-xs rounded-full bg-[rgba(236,144,50,0.14)] text-[#ec9032] font-semibold px-2.5 py-1">{d?.investigacion?.pendiente ?? 0} pendientes</span>
          </div>
          {!d ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /> : !pendientes.length
            ? <p className="text-sm text-muted-foreground py-6 text-center">Todo investigado este mes.</p>
            : (
              <div className="space-y-2">
                {(verTodas ? pendientes : pendientes.slice(0, 6)).map((p) => (
                  <div key={`${p.sucursal}-${p.fecha}`} className="flex items-center gap-3 rounded-xl border px-3 py-2.5">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold">{p.nombre} · {fechaCorta(p.fecha)}</p>
                      <p className="text-xs text-muted-foreground">{p.pendientes} de {p.total} caritas sin investigar</p>
                    </div>
                    <Button size="sm" className="h-8 bg-[#1e395e] text-white" onClick={() => setDia(p)} data-testid="caritas-investigar"><Search className="h-3.5 w-3.5 mr-1" /> Investigar</Button>
                  </div>
                ))}
                {pendientes.length > 6 && <Button variant="ghost" size="sm" onClick={() => setVerTodas((v) => !v)}>{verTodas ? 'Ver menos' : `Ver los ${pendientes.length} días pendientes`}</Button>}
              </div>
            )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4">
        <div className="rounded-[16px] bg-card border shadow-card overflow-hidden">
          <p className="font-semibold p-4 pb-2">Resumen por sucursal</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground"><tr className="text-left">
                <th className="px-4 py-2 font-medium">Sucursal</th><th className="px-3 py-2 font-medium text-right">Felices</th><th className="px-3 py-2 font-medium text-right">Tristes</th>
                <th className="px-3 py-2 font-medium text-right">% felicidad</th><th className="px-3 py-2 font-medium text-right">Quejas</th><th className="px-3 py-2 font-medium">Estado</th>
              </tr></thead>
              <tbody>
                {d?.resumen?.map((r) => (
                  <tr key={r.sucursal} className="border-t">
                    <td className="px-4 py-2.5 font-medium">{r.nombre}</td><td className="px-3 py-2.5 text-right">{fmtN(r.felices)}</td>
                    <td className="px-3 py-2.5 text-right">{fmtN(r.tristes)}</td><td className="px-3 py-2.5 text-right">{r.pct != null ? `${r.pct.toFixed(2)} %` : '—'}</td>
                    <td className="px-3 py-2.5 text-right">{r.quejas}</td>
                    <td className="px-3 py-2.5">
                      {!r.dias ? <span className="text-xs text-muted-foreground">Sin conteo este mes</span>
                        : r.pendientes ? <span className="text-xs rounded-full bg-[rgba(236,144,50,0.14)] text-[#ec9032] font-semibold px-2 py-0.5">{r.pendientes} pendiente{r.pendientes === 1 ? '' : 's'}</span>
                          : <span className="text-xs rounded-full bg-[rgba(22,163,74,0.12)] text-[#16a34a] font-semibold px-2 py-0.5">Al día</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div className="rounded-[16px] bg-card border shadow-card p-4">
          <p className="font-semibold">Resultado de las investigaciones</p>
          <p className="text-xs text-muted-foreground mb-3">{d?.total_quejas ?? 0} quejas · {d?.relevantes ?? 0} relevantes</p>
          {[['erroneo', 'Erróneo (marcó por error o por juego)', '#64748b'], ['insatisfecho', 'Insatisfecho', '#c2410c'], ['molesto', 'Molesto', '#dc2626']].map(([k, l, c]) => {
            const n = d?.investigacion?.[k] || 0; const p = totalInv ? Math.round((n * 100) / totalInv) : 0;
            return (
              <div key={k} className="mb-3">
                <div className="flex justify-between text-sm"><span>{l}</span><span className="text-muted-foreground">{n} · {p} %</span></div>
                <div className="h-2 rounded-full bg-muted mt-1 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${p}%`, background: c }} /></div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-[16px] bg-card border shadow-card overflow-hidden">
        <p className="font-semibold p-4 pb-2">Conteos de {mesTexto(mes)}</p>
        {!d?.conteos?.length ? <p className="text-sm text-muted-foreground px-4 pb-4">Todavía no hay conteos este mes.</p> : (
          <div className="overflow-x-auto max-h-[360px]">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground sticky top-0"><tr className="text-left">
                <th className="px-4 py-2 font-medium">Día</th><th className="px-3 py-2 font-medium">Sucursal</th><th className="px-3 py-2 font-medium text-right">Felices</th>
                <th className="px-3 py-2 font-medium text-right">Tristes</th><th className="px-3 py-2 font-medium text-right">%</th><th className="px-3 py-2 font-medium">Cargó</th><th />
              </tr></thead>
              <tbody>
                {d.conteos.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="px-4 py-2">{fechaCorta(c.fecha)}</td><td className="px-3 py-2">{nombre(c.sucursal)}</td>
                    <td className="px-3 py-2 text-right">{fmtN(c.felices)}</td><td className="px-3 py-2 text-right">{c.tristes}</td>
                    <td className="px-3 py-2 text-right">{pct(c.felices, c.tristes)}</td><td className="px-3 py-2 text-muted-foreground">{c.creado_por_nombre}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{c.puede_editar && <>
                      <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setCorregir(c)}><Pencil className="h-4 w-4" /></Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600" onClick={() => borrar(c)}><Trash2 className="h-4 w-4" /></Button></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <DiaDialog dia={dia} meta={meta} onClose={() => setDia(null)} onCambio={cargar} />
      <Dialog open={!!corregir} onOpenChange={(v) => !v && setCorregir(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader><DialogTitle>Corregir conteo</DialogTitle></DialogHeader>
          {corregir && <ConteoForm meta={meta} inicial={corregir} compacto onGuardado={() => { setCorregir(null); cargar(); }} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
