// Pestaña «Activación»: registro diario de etiquetas magnéticas y dispositivos
// lanyard activados en caja / entrega, con la lista del mes y el resumen por tienda.
import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Loader2, Tag } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RegistroSimpleDialog, useEdicion, Acciones } from './TablerosExtra';
import { Selector, fechaCorta, mesTexto, nombreSucursal, fmtN } from './comunes';

export default function ActivacionTab({ meta }) {
  const [em, setEm] = useState(null);
  const [mes, setMes] = useState((meta.hoy || '').slice(0, 7));
  const [sucursal, setSucursal] = useState('');
  const [d, setD] = useState(null);

  useEffect(() => { api.get('/eccp/meta').then(({ data }) => setEm(data)).catch(() => {}); }, []);
  const cargar = useCallback(() => {
    api.get('/eccp/tablero/activacion', { params: { mes, ...(sucursal ? { sucursal } : {}) } })
      .then(({ data }) => setD(data)).catch(() => setD({ detalle: [], por_sucursal: [], etiquetas: 0, lanyard: 0 }));
  }, [mes, sucursal]);
  useEffect(() => { cargar(); }, [cargar]);
  const { dlg, setDlg, borrar } = useEdicion('activacion', cargar);
  const filas = d ? [...d.detalle].sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0)) : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-2 items-end">
          <div className="space-y-1"><label className="text-xs text-muted-foreground">Mes</label>
            <Input type="month" value={mes} max={(meta.hoy || '').slice(0, 7)} onChange={(e) => e.target.value && setMes(e.target.value)} className="h-10 w-[170px]" /></div>
          {meta.ve_todas && <div className="space-y-1 w-[160px]"><label className="text-xs text-muted-foreground">Sucursal</label>
            <Selector value={sucursal} onChange={setSucursal}><option value="">Todas</option>{meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</Selector></div>}
        </div>
        {meta.puede_registrar && (
          <Button className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" onClick={() => setDlg({ open: true, registro: null })} data-testid="activacion-nuevo">
            <Plus className="h-4 w-4 mr-1.5" /> Nueva activación</Button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
        <div className="rounded-[16px] bg-card border shadow-card overflow-hidden">
          {!d ? <div className="py-16 grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            : !filas.length ? <div className="py-16 text-center text-muted-foreground"><Tag className="h-10 w-10 mx-auto mb-2 opacity-40" /><p className="text-sm">Sin activaciones en {mesTexto(mes)}.</p></div>
              : (
                <div className="overflow-x-auto max-h-[620px]">
                  <table className="w-full text-sm" data-testid="activacion-tabla">
                    <thead className="bg-[#1e395e] text-white text-xs sticky top-0"><tr className="text-left">
                      <th className="px-3 py-2.5 font-medium">Día</th><th className="px-3 py-2.5 font-medium">Sucursal</th><th className="px-3 py-2.5 font-medium">Área</th>
                      <th className="px-3 py-2.5 font-medium">Responsable</th><th className="px-3 py-2.5 font-medium text-right">Etiq. magnética</th>
                      <th className="px-3 py-2.5 font-medium text-right">Lanyard</th><th />
                    </tr></thead>
                    <tbody>{filas.map((r) => (
                      <tr key={r.id} className="border-t hover:bg-muted/30">
                        <td className="px-3 py-2 whitespace-nowrap">{fechaCorta(r.fecha)}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{nombreSucursal(meta, r.sucursal)}</td>
                        <td className="px-3 py-2">{r.area}</td>
                        <td className="px-3 py-2">{r.responsable || <span className="text-muted-foreground">—</span>}
                          {r.observacion && <p className="text-xs text-muted-foreground">{r.observacion}</p>}</td>
                        <td className="px-3 py-2 text-right font-semibold">{fmtN(r.etiquetas)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{fmtN(r.lanyard)}</td>
                        <td className="px-2 py-1 text-right"><Acciones r={r} onEditar={(x) => setDlg({ open: true, registro: x })} onBorrar={borrar} /></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
        </div>

        <div className="rounded-[16px] bg-card border shadow-card p-4 h-fit">
          <p className="font-semibold">Activación · {mesTexto(mes)}</p>
          <div className="grid grid-cols-2 gap-2 mt-3">
            <div className="rounded-xl bg-[#e6f6fc] p-3"><p className="text-2xl font-bold text-[#1e395e]">{fmtN(d?.etiquetas)}</p><p className="text-xs text-muted-foreground">Etiquetas magnéticas</p></div>
            <div className="rounded-xl bg-[#fdf1e4] p-3"><p className="text-2xl font-bold text-[#1e395e]">{fmtN(d?.lanyard)}</p><p className="text-xs text-muted-foreground">Dispositivos lanyard</p></div>
          </div>
          <div className="mt-4 space-y-2.5">
            {(d?.por_sucursal || []).map((s) => (
              <div key={s.nombre}>
                <div className="flex justify-between text-sm"><span>{s.nombre}</span><span className="text-muted-foreground">{fmtN(s.etiquetas)} · {fmtN(s.lanyard)}</span></div>
              </div>
            ))}
            {d && !d.por_sucursal?.length && <p className="text-sm text-muted-foreground">Sin datos este mes.</p>}
          </div>
        </div>
      </div>

      <RegistroSimpleDialog clase="activacion" open={dlg.open} registro={dlg.registro} meta={meta} eccpMeta={em}
        onOpenChange={(v) => setDlg((x) => ({ ...x, open: v }))} onGuardado={cargar} />
    </div>
  );
}
