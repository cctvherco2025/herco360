import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Minus, Trash2, Pencil, Loader2, Camera, AlertTriangle, PackageX, X } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { confirmar } from '@/components/ConfirmDialog';
import ArticleAutocomplete from '@/components/ArticleAutocomplete';
import { compressImage } from '@/lib/flosPhoto';
import { ElegirPersona } from './RegistroDialog';
import { Selector, Campo, fechaCorta, mesTexto, fmtL, nombreSucursal, FotoApi } from './comunes';

const productoVacio = () => ({ key: Math.random().toString(36).slice(2), nombre: '', cantidad: 1, valor: '' });

function vacio(meta, em) {
  return {
    fecha: meta.hoy, sucursal: meta.ve_todas ? meta.sucursales[0].id : meta.mi_sucursal, factura: '',
    tipo: em?.decomiso_tipos?.[0] || '', area: 'Caja', cajero_id: '', cajero_nombre: '', observacion: '',
    productos: [productoVacio()],
  };
}

export function DecomisoDialog({ open, onOpenChange, meta, em, registro, onGuardado }) {
  const [f, setF] = useState(() => vacio(meta, em));
  const [gente, setGente] = useState([]);
  const [fotos, setFotos] = useState([]); // nuevas: {blob, url}
  const [conservar, setConservar] = useState([]);
  const [previos, setPrevios] = useState([]);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (registro) {
      setF({ ...registro, productos: registro.productos.map((p) => ({ ...p, key: Math.random().toString(36).slice(2) })) });
      setConservar((registro.fotos || []).map((x) => x.id));
    } else { setF(vacio(meta, em)); setConservar([]); }
    setFotos([]);
  }, [open, registro, meta, em]);

  useEffect(() => {
    if (!open || !f.sucursal) return;
    api.get('/bitacora/colaboradores', { params: { sucursal: f.sucursal } }).then(({ data }) => setGente(data)).catch(() => setGente([]));
  }, [open, f.sucursal]);

  // aviso de reincidencia del cajero en el mes
  useEffect(() => {
    if (!open || !f.cajero_nombre.trim() || !f.fecha) { setPrevios([]); return; }
    const t = setTimeout(() => {
      api.get('/eccp/decomisos/cajero', { params: { nombre: f.cajero_nombre, mes: f.fecha.slice(0, 7), excluir: registro?.id || '' } })
        .then(({ data }) => setPrevios(data)).catch(() => setPrevios([]));
    }, 400);
    return () => clearTimeout(t);
  }, [open, f.cajero_nombre, f.fecha, registro]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setProd = (key, k, v) => setF((x) => ({ ...x, productos: x.productos.map((p) => (p.key === key ? { ...p, [k]: v } : p)) }));
  const unidades = f.productos.reduce((a, p) => a + (+p.cantidad || 0), 0);
  const total = f.productos.reduce((a, p) => a + (+p.cantidad || 0) * (+p.valor || 0), 0);
  const sugerir = useCallback((q) => api.get('/eccp/decomisos/productos', { params: { q } }).then(({ data }) => data), []);

  const agregarFotos = async (files) => {
    const lista = [...files].slice(0, 6 - fotos.length - conservar.length);
    for (const file of lista) {
      try { const { blob, dataUrl } = await compressImage(file); setFotos((x) => [...x, { blob, url: dataUrl }]); }
      catch (e) { toast.error('No se pudo leer una foto'); }
    }
  };

  const guardar = async () => {
    const productos = f.productos.filter((p) => p.nombre.trim());
    if (!productos.length) { toast.error('Agrega al menos un producto'); return; }
    if (productos.some((p) => p.valor === '' || +p.valor < 0)) { toast.error('Falta el valor de algún producto'); return; }
    if (!f.cajero_nombre.trim()) { toast.error('Indica el cajero o usuario'); return; }
    setGuardando(true);
    try {
      const fd = new FormData();
      fd.append('data', JSON.stringify({ ...f, productos: productos.map(({ nombre, cantidad, valor }) => ({ nombre, cantidad: +cantidad, valor: +valor })), fotos_conservar: conservar }));
      fotos.forEach((x, i) => fd.append('fotos', x.blob, `foto${i + 1}.jpg`));
      const cfg = { headers: { 'Content-Type': 'multipart/form-data' } };
      if (registro) await api.put(`/eccp/decomisos/${registro.id}`, fd, cfg);
      else await api.post('/eccp/decomisos', fd, cfg);
      toast.success(registro ? 'Decomiso actualizado' : 'Decomiso guardado');
      onGuardado?.(); onOpenChange(false);
    } catch (e) { toast.error(e?.response?.data?.detail || 'No se pudo guardar'); }
    finally { setGuardando(false); }
  };

  if (!em) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[880px] w-[calc(100vw-1rem)] max-h-[92vh] overflow-y-auto rounded-2xl" data-testid="decomiso-dialog">
        <DialogHeader><DialogTitle className="font-heading text-xl">{registro ? 'Editar decomiso' : 'Registrar decomiso'}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <section className="rounded-xl border p-4">
            <p className="text-sm font-semibold mb-2.5">Datos del decomiso</p>
            <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-3 gap-3">
              <Campo label="Fecha"><Input type="date" value={f.fecha} max={meta.hoy} onChange={(e) => set('fecha', e.target.value)} className="h-10" /></Campo>
              <Campo label="Sucursal"><Selector value={f.sucursal} disabled={!meta.ve_todas} onChange={(v) => setF((x) => ({ ...x, sucursal: v, cajero_id: '', cajero_nombre: '' }))}>
                {meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</Selector></Campo>
              <Campo label="# Factura"><Input value={f.factura} onChange={(e) => set('factura', e.target.value)} className="h-10" placeholder="Opcional" data-testid="decomiso-factura" /></Campo>
              <Campo label="Tipo de decomiso"><Selector value={f.tipo} onChange={(v) => set('tipo', v)} data-testid="decomiso-tipo">{em.decomiso_tipos.map((t) => <option key={t}>{t}</option>)}</Selector></Campo>
              <Campo label="Área"><Selector value={f.area} onChange={(v) => set('area', v)}>{em.decomiso_areas.map((t) => <option key={t}>{t}</option>)}</Selector></Campo>
              <Campo label="Cajero / usuario">
                <ElegirPersona key={`${f.sucursal}-${open}-${registro?.id || ''}`} gente={gente} id={f.cajero_id} nombre={f.cajero_nombre} placeholder="Buscar…" testid="decomiso-cajero"
                  onChange={(id, nombre) => setF((x) => ({ ...x, cajero_id: id, cajero_nombre: nombre }))} />
              </Campo>
            </div>
          </section>

          <section className="rounded-xl border p-4">
            <p className="text-sm font-semibold mb-2.5">Productos decomisados</p>
            <div className="space-y-2">
              <div className="hidden sm:grid grid-cols-[1fr_120px_110px_110px_36px] gap-2 text-xs text-muted-foreground px-1">
                <span>Producto</span><span>Cantidad</span><span>Valor unit.</span><span className="text-right">Total</span><span />
              </div>
              {f.productos.map((p, i) => (
                <div key={p.key} className="grid grid-cols-2 sm:grid-cols-[1fr_120px_110px_110px_36px] gap-2 items-center rounded-lg sm:rounded-none border sm:border-0 p-2 sm:p-0">
                  <div className="col-span-2 sm:col-span-1">
                    <ArticleAutocomplete value={p.nombre} onChange={(v) => setProd(p.key, 'nombre', v)} fetchSuggestions={sugerir} placeholder="Nombre del producto" testid={`decomiso-producto-${i}`}
                      onSelect={(nombre, s) => setF((x) => ({ ...x, productos: x.productos.map((q) => (q.key === p.key ? { ...q, nombre, valor: q.valor === "" && s?.valor != null ? s.valor : q.valor } : q)) }))} />
                  </div>
                  <div className="flex items-center gap-1">
                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => setProd(p.key, 'cantidad', Math.max(1, (+p.cantidad || 1) - 1))}><Minus className="h-3.5 w-3.5" /></Button>
                    <Input type="number" min={1} value={p.cantidad} onChange={(e) => setProd(p.key, 'cantidad', e.target.value)} className="h-9 text-center px-1" />
                    <Button type="button" size="icon" variant="outline" className="h-9 w-9 shrink-0" onClick={() => setProd(p.key, 'cantidad', (+p.cantidad || 0) + 1)}><Plus className="h-3.5 w-3.5" /></Button>
                  </div>
                  <Input type="number" min={0} step="0.01" value={p.valor} onChange={(e) => setProd(p.key, 'valor', e.target.value)} className="h-9" placeholder="L 0.00" data-testid={`decomiso-valor-${i}`} />
                  <span className="text-sm font-semibold text-right">{fmtL((+p.cantidad || 0) * (+p.valor || 0))}</span>
                  <Button type="button" size="icon" variant="ghost" className="h-9 w-9 text-red-600 justify-self-end" disabled={f.productos.length === 1}
                    onClick={() => setF((x) => ({ ...x, productos: x.productos.filter((q) => q.key !== p.key) }))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
              <Button type="button" variant="outline" size="sm" onClick={() => setF((x) => ({ ...x, productos: [...x.productos, productoVacio()] }))} data-testid="decomiso-agregar-producto">
                <Plus className="h-4 w-4 mr-1" /> Agregar producto</Button>
              <p className="text-sm"><span className="text-muted-foreground">{unidades} unidades · Total decomisado</span> <b className="font-heading text-base">{fmtL(total)}</b></p>
            </div>
            <p className="text-[11px] text-muted-foreground mt-2">Un decomiso con varios productos queda como un solo registro. El total se calcula solo.</p>
          </section>

          <section className="rounded-xl border p-4">
            <p className="text-sm font-semibold mb-2.5">Evidencia y observaciones</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {registro?.fotos?.filter((x) => conservar.includes(x.id)).map((x) => (
                <div key={x.id} className="relative">
                  <FotoApi url={`/eccp/decomisos/${registro.id}/foto/${x.id}`} className="h-20 w-20 rounded-lg object-cover" />
                  <button type="button" className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-red-600 text-white grid place-items-center" onClick={() => setConservar((c) => c.filter((y) => y !== x.id))}><X className="h-3 w-3" /></button>
                </div>
              ))}
              {fotos.map((x, i) => (
                <div key={x.url} className="relative">
                  <img src={x.url} alt="" className="h-20 w-20 rounded-lg object-cover" />
                  <button type="button" className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-red-600 text-white grid place-items-center" onClick={() => setFotos((y) => y.filter((_, j) => j !== i))}><X className="h-3 w-3" /></button>
                </div>
              ))}
              {fotos.length + conservar.length < 6 && (
                <label className="h-20 w-20 rounded-lg border-2 border-dashed grid place-items-center cursor-pointer text-muted-foreground hover:bg-muted/50">
                  <span className="text-center text-[11px]"><Camera className="h-5 w-5 mx-auto mb-0.5" />Foto</span>
                  <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { agregarFotos(e.target.files); e.target.value = ''; }} />
                </label>
              )}
            </div>
            <Textarea value={f.observacion} onChange={(e) => set('observacion', e.target.value)} rows={2} placeholder="Observación (opcional)" />
          </section>

          {previos.length > 0 && (
            <div className="rounded-xl border border-[#ec9032]/40 bg-[rgba(236,144,50,0.08)] p-3 flex gap-2.5">
              <AlertTriangle className="h-5 w-5 text-[#ec9032] shrink-0" />
              <div className="text-sm">
                <p className="font-semibold">{previos.length + 1}.º decomiso del mes para {f.cajero_nombre}</p>
                <p className="text-muted-foreground text-xs">Antes: {previos.map((x) => `${fechaCorta(x.fecha)} (${x.tipo.toLowerCase()}, ${fmtL(x.total)})`).join(' y ')}.</p>
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
            <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" disabled={guardando} onClick={guardar} data-testid="decomiso-guardar">
              {guardando && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} Guardar decomiso
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export default function DecomisosTab({ meta }) {
  const [em, setEm] = useState(null);
  const [mes, setMes] = useState((meta.hoy || '').slice(0, 7));
  const [sucursal, setSucursal] = useState('');
  const [tipo, setTipo] = useState('');
  const [d, setD] = useState(null);
  const [dialogo, setDialogo] = useState({ open: false, registro: null });
  const [abierto, setAbierto] = useState(null);

  useEffect(() => { api.get('/eccp/meta').then(({ data }) => setEm(data)).catch(() => {}); }, []);
  const cargar = useCallback(() => {
    api.get('/eccp/decomisos', { params: { mes, ...(sucursal ? { sucursal } : {}), ...(tipo ? { tipo } : {}) } }).then(({ data }) => setD(data)).catch(() => {});
  }, [mes, sucursal, tipo]);
  useEffect(() => { cargar(); }, [cargar]);

  const borrar = async (r) => {
    const ok = await confirmar({
      tipo: 'danger', titulo: '¿Eliminar decomiso?', mensaje: <>Se quitará el decomiso del <b>{fechaCorta(r.fecha)}</b> por <b>{fmtL(r.total)}</b>.</>,
      textoConfirmar: 'Eliminar', textoCargando: 'Eliminando…', textoExito: 'Decomiso eliminado', accion: () => api.delete(`/eccp/decomisos/${r.id}`),
    });
    if (ok) cargar();
  };
  const maxSuc = useMemo(() => Math.max(1, ...(d?.por_sucursal || []).map((x) => x.total)), [d]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap gap-2 items-end">
          <div className="space-y-1"><label className="text-xs text-muted-foreground">Mes</label>
            <Input type="month" value={mes} max={(meta.hoy || '').slice(0, 7)} onChange={(e) => e.target.value && setMes(e.target.value)} className="h-10 w-[170px]" /></div>
          {meta.ve_todas && <div className="space-y-1 w-[160px]"><label className="text-xs text-muted-foreground">Sucursal</label>
            <Selector value={sucursal} onChange={setSucursal}><option value="">Todas</option>{meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</Selector></div>}
          <div className="space-y-1 w-[190px]"><label className="text-xs text-muted-foreground">Tipo</label>
            <Selector value={tipo} onChange={setTipo}><option value="">Todos</option>{em?.decomiso_tipos?.map((t) => <option key={t}>{t}</option>)}</Selector></div>
        </div>
        {meta.puede_registrar && <Button className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" onClick={() => setDialogo({ open: true, registro: null })} data-testid="decomiso-nuevo">
          <Plus className="h-4 w-4 mr-1.5" /> Nuevo decomiso</Button>}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
        <div className="rounded-[16px] bg-card border shadow-card overflow-hidden">
          {!d ? <div className="py-16 grid place-items-center"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
            : !d.items.length ? <div className="py-16 text-center text-muted-foreground"><PackageX className="h-10 w-10 mx-auto mb-2 opacity-40" /><p className="text-sm">Sin decomisos en {mesTexto(mes)}.</p></div>
              : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm" data-testid="decomisos-tabla">
                    <thead className="bg-muted/50 text-xs text-muted-foreground"><tr className="text-left">
                      <th className="px-4 py-2.5 font-medium">Día</th><th className="px-3 py-2.5 font-medium">Sucursal · área</th><th className="px-3 py-2.5 font-medium">Tipo</th>
                      <th className="px-3 py-2.5 font-medium">Cajero</th><th className="px-3 py-2.5 font-medium">Productos</th><th className="px-3 py-2.5 font-medium text-right">Total</th><th />
                    </tr></thead>
                    <tbody>
                      {d.items.map((r) => (
                        <React.Fragment key={r.id}>
                          <tr className="border-t align-top hover:bg-muted/30 cursor-pointer" onClick={() => setAbierto(abierto === r.id ? null : r.id)}>
                            <td className="px-4 py-3 whitespace-nowrap font-semibold">{fechaCorta(r.fecha)}{r.factura && <p className="text-xs font-normal text-muted-foreground">#{r.factura}</p>}</td>
                            <td className="px-3 py-3 whitespace-nowrap">{nombreSucursal(meta, r.sucursal)}<p className="text-xs text-muted-foreground">{r.area}</p></td>
                            <td className="px-3 py-3">{r.tipo}</td><td className="px-3 py-3 whitespace-nowrap">{r.cajero_nombre}</td>
                            <td className="px-3 py-3"><p className="line-clamp-2">{r.productos.map((p) => `${p.cantidad} × ${p.nombre}`).join(', ')}</p></td>
                            <td className="px-3 py-3 text-right font-semibold whitespace-nowrap">{fmtL(r.total)}</td>
                            <td className="px-3 py-3 whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>{r.puede_editar && <>
                              <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setDialogo({ open: true, registro: r })}><Pencil className="h-4 w-4" /></Button>
                              <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600" onClick={() => borrar(r)}><Trash2 className="h-4 w-4" /></Button></>}</td>
                          </tr>
                          {abierto === r.id && (
                            <tr className="bg-muted/20"><td colSpan={7} className="px-4 py-3">
                              <table className="text-xs w-full max-w-xl mb-2"><tbody>
                                {r.productos.map((p, i) => <tr key={i}><td className="py-0.5">{p.nombre}</td><td className="text-right">{p.cantidad} × {fmtL(p.valor)}</td><td className="text-right font-semibold">{fmtL(p.total)}</td></tr>)}
                              </tbody></table>
                              {r.observacion && <p className="text-xs mb-2"><b>Observación:</b> {r.observacion}</p>}
                              <div className="flex gap-2 flex-wrap">{r.fotos?.map((x) => <FotoApi key={x.id} url={`/eccp/decomisos/${r.id}/foto/${x.id}`} className="h-24 w-24 rounded-lg object-cover" />)}</div>
                              <p className="text-[11px] text-muted-foreground mt-1">Registró {r.creado_por_nombre}</p>
                            </td></tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
        </div>
        <div className="rounded-[16px] bg-card border shadow-card p-4 h-fit">
          <p className="font-semibold">Decomisos · {mesTexto(mes)}</p>
          <p className="text-sm text-muted-foreground mb-3">{fmtL(d?.total)} · {d?.cantidad ?? 0} decomisos</p>
          {d?.por_sucursal?.map((s) => (
            <div key={s.sucursal} className="mb-2.5">
              <div className="flex justify-between text-sm"><span>{s.nombre}</span><span className="text-muted-foreground">{fmtL(s.total)} · {s.n}</span></div>
              <div className="h-2 rounded-full bg-muted mt-1 overflow-hidden"><div className="h-full rounded-full bg-[#1e395e]" style={{ width: `${(s.total * 100) / maxSuc}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
      <DecomisoDialog open={dialogo.open} registro={dialogo.registro} meta={meta} em={em}
        onOpenChange={(v) => setDialogo((x) => ({ ...x, open: v }))} onGuardado={cargar} />
    </div>
  );
}
