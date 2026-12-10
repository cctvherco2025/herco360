import React, { useCallback, useEffect, useState } from 'react';
import { Plus, FileSpreadsheet, Search, Pencil, Trash2, Loader2, ClipboardList } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { confirmar } from '@/components/ConfirmDialog';
import RegistroDialog from './RegistroDialog';
import { TipoChip, ResultadoChip, detalleResultado, fechaCorta, nombreSucursal, descargar, Selector, TIPO_COLOR } from './comunes';

const primeroDelMes = (hoy) => (hoy ? `${hoy.slice(0, 7)}-01` : '');

export default function BitacoraTab({ meta, onCambio }) {
  const [filtros, setFiltros] = useState(() => ({ tipo: '', sucursal: '', area: '', resultado: '', desde: primeroDelMes(meta?.hoy), hasta: meta?.hoy || '', q: '' }));
  const [datos, setDatos] = useState({ items: [], conteo: {}, total: 0 });
  const [cargando, setCargando] = useState(true);
  const [dialogo, setDialogo] = useState({ open: false, registro: null });
  const [q, setQ] = useState('');

  useEffect(() => { const t = setTimeout(() => setFiltros((f) => ({ ...f, q })), 350); return () => clearTimeout(t); }, [q]);

  const params = Object.fromEntries(Object.entries(filtros).filter(([, v]) => v));
  const clave = JSON.stringify(params);
  const cargar = useCallback(async () => {
    setCargando(true);
    try { const { data } = await api.get('/bitacora', { params: JSON.parse(clave) }); setDatos(data); } catch (e) { /* sin acceso */ }
    finally { setCargando(false); }
  }, [clave]);
  useEffect(() => { cargar(); }, [cargar]);

  const set = (k, v) => setFiltros((f) => ({ ...f, [k]: v, ...(k === 'tipo' ? { resultado: '' } : {}) }));
  const guardado = () => { cargar(); onCambio?.(); };

  const borrar = async (r) => {
    const ok = await confirmar({
      tipo: 'danger', titulo: '¿Eliminar registro?',
      mensaje: <>Se quitará de la bitácora el registro del <b>{fechaCorta(r.fecha)} a las {r.hora}</b> ({meta.tipos[r.tipo]}).</>,
      textoConfirmar: 'Eliminar', textoCargando: 'Eliminando…', textoExito: 'Registro eliminado',
      accion: () => api.delete(`/bitacora/${r.id}`),
    });
    if (ok) guardado();
  };

  const resultadosFiltro = filtros.tipo ? meta.resultados[filtros.tipo]
    : Object.assign({}, ...Object.values(meta.resultados));
  const chips = [['', 'Todos', datos.total], ...Object.entries(meta.tipos).map(([k, v]) => [k, v, datos.conteo?.[k] || 0])];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {chips.map(([k, l, n]) => (
            <button key={k || 'todos'} type="button" onClick={() => set('tipo', k)} data-testid={`bitacora-filtro-tipo-${k || 'todos'}`}
              className={`inline-flex items-center gap-2 h-9 rounded-full border px-3.5 text-sm ${filtros.tipo === k ? 'bg-[#1e395e] text-white border-[#1e395e]' : 'bg-card hover:bg-muted/50'}`}>
              {k && <span className="h-2 w-2 rounded-full" style={{ background: TIPO_COLOR[k] }} />}
              {l} <span className={`text-xs ${filtros.tipo === k ? 'text-white/70' : 'text-muted-foreground'}`}>{n.toLocaleString('es')}</span>
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => descargar('/bitacora/export', params, 'bitacora.xlsx')} data-testid="bitacora-export">
            <FileSpreadsheet className="h-4 w-4 mr-1.5" /> Exportar Excel
          </Button>
          {meta.puede_registrar && (
            <Button className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" onClick={() => setDialogo({ open: true, registro: null })} data-testid="bitacora-nuevo">
              <Plus className="h-4 w-4 mr-1.5" /> Nuevo registro
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-[16px] bg-card border shadow-card p-4 grid grid-cols-2 md:grid-cols-[1.6fr_1fr_1fr_1fr_1fr_1fr] gap-3">
        <div className="col-span-2 md:col-span-1 space-y-1">
          <label className="text-xs text-muted-foreground">Buscar</label>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Descripción, colaborador, pasillo…" className="h-10 pl-9" data-testid="bitacora-buscar" />
          </div>
        </div>
        {meta.ve_todas && (
          <div className="space-y-1"><label className="text-xs text-muted-foreground">Sucursal</label>
            <Selector value={filtros.sucursal} onChange={(v) => set('sucursal', v)}>
              <option value="">Todas</option>{meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </Selector></div>
        )}
        <div className="space-y-1"><label className="text-xs text-muted-foreground">Área</label>
          <Selector value={filtros.area} onChange={(v) => set('area', v)}>
            <option value="">Todas</option>{meta.areas.map((a) => <option key={a} value={a}>{a}</option>)}
          </Selector></div>
        <div className="space-y-1"><label className="text-xs text-muted-foreground">Resultado</label>
          <Selector value={filtros.resultado} onChange={(v) => set('resultado', v)}>
            <option value="">Todos</option>{Object.entries(resultadosFiltro).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Selector></div>
        <div className="space-y-1"><label className="text-xs text-muted-foreground">Desde</label>
          <Input type="date" value={filtros.desde} max={filtros.hasta || undefined} onChange={(e) => set('desde', e.target.value)} className="h-10" /></div>
        <div className="space-y-1"><label className="text-xs text-muted-foreground">Hasta</label>
          <Input type="date" value={filtros.hasta} min={filtros.desde || undefined} onChange={(e) => set('hasta', e.target.value)} className="h-10" /></div>
      </div>

      <div className="rounded-[16px] bg-card border shadow-card overflow-hidden">
        {cargando ? (
          <div className="py-16 grid place-items-center text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" /></div>
        ) : !datos.items.length ? (
          <div className="py-16 text-center text-muted-foreground">
            <ClipboardList className="h-10 w-10 mx-auto mb-2 opacity-40" />
            <p className="text-sm">No hay registros con estos filtros.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="bitacora-tabla">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr className="text-left">
                  <th className="px-4 py-2.5 font-medium">Fecha y hora</th><th className="px-3 py-2.5 font-medium">Tipo</th>
                  <th className="px-3 py-2.5 font-medium">Sucursal · área</th><th className="px-3 py-2.5 font-medium min-w-[280px]">Descripción</th>
                  <th className="px-3 py-2.5 font-medium">Avisado a</th><th className="px-3 py-2.5 font-medium">Resultado</th><th className="px-3 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {datos.items.map((r) => (
                  <tr key={r.id} className="border-t align-top hover:bg-muted/30">
                    <td className="px-4 py-3 whitespace-nowrap"><p className="font-semibold">{fechaCorta(r.fecha)}</p><p className="text-xs text-muted-foreground">{r.hora}</p></td>
                    <td className="px-3 py-3"><TipoChip tipo={r.tipo} meta={meta} /></td>
                    <td className="px-3 py-3 whitespace-nowrap"><p>{nombreSucursal(meta, r.sucursal)}</p><p className="text-xs text-muted-foreground">{r.area}{r.ubicacion ? ` · ${r.ubicacion}` : ''}</p></td>
                    <td className="px-3 py-3"><p className="line-clamp-3">{r.descripcion}</p></td>
                    <td className="px-3 py-3 whitespace-nowrap">{r.avisado_nombre || '—'}</td>
                    <td className="px-3 py-3 whitespace-nowrap"><ResultadoChip r={r} meta={meta} /><p className="text-xs text-muted-foreground mt-1">{detalleResultado(r)}</p></td>
                    <td className="px-3 py-3 whitespace-nowrap text-right">
                      {r.puede_editar && (
                        <>
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Editar" onClick={() => setDialogo({ open: true, registro: r })}><Pencil className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600" title="Eliminar" onClick={() => borrar(r)}><Trash2 className="h-4 w-4" /></Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {datos.items.length >= 1000 && <p className="text-xs text-muted-foreground px-4 py-2 border-t">Se muestran los 1,000 más recientes; el Excel trae todos.</p>}
          </div>
        )}
      </div>

      <RegistroDialog open={dialogo.open} registro={dialogo.registro} meta={meta}
        onOpenChange={(v) => setDialogo((d) => ({ ...d, open: v }))} onGuardado={guardado} />
    </div>
  );
}
