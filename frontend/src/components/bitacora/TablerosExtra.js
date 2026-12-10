import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Plus, Pencil, Trash2, Camera, X, ExternalLink } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList, Legend,
  ComposedChart, Line, LineChart, PieChart, Pie, Cell,
} from 'recharts';
import { Link } from 'react-router-dom';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { confirmar } from '@/components/ConfirmDialog';
import { compressImage } from '@/lib/flosPhoto';
import { Tarjeta, Indicador, BarrasH, Columnas, Historico } from './Tableros';
import { DecomisoDialog } from './DecomisosTab';
import { Selector, Campo, fechaCorta, mesTexto, fmtL, fmtN, nombreSucursal, ResultadoChip, FotoApi, Vacio, MESES_CORTO } from './comunes';

const AZUL = '#1e395e'; const CELESTE = '#00a5df'; const VERDE = '#16a34a'; const ROJO = '#dc2626';

function useTablero(url, params) {
  const clave = JSON.stringify(params);
  const [d, setD] = useState(null);
  const [cargando, setCargando] = useState(true);
  const cargar = useCallback(() => {
    setCargando(true);
    const p = Object.fromEntries(Object.entries(JSON.parse(clave)).filter(([, v]) => v !== '' && v != null && v !== false));
    return api.get(url, { params: p }).then(({ data }) => setD(data)).catch(() => setD(null)).finally(() => setCargando(false));
  }, [url, clave]);
  useEffect(() => { cargar(); }, [cargar]);
  return { d, cargando, cargar };
}

function Cargando() { return <div className="py-24 grid place-items-center text-muted-foreground"><Loader2 className="h-6 w-6 animate-spin" /></div>; }

const variacion = (a, b) => (b ? `${a >= b ? '▲' : '▼'} ${Math.abs(a - b)} vs mes anterior` : null);
const pctVar = (v) => (v == null ? null : `${v >= 0 ? '▲' : '▼'} ${Math.abs(v)} % vs mes anterior`);

function BarrasDobles({ datos, a, b, colA, colB, nomA, nomB, horizontal }) {
  if (!datos.length) return <Vacio />;
  return (
    <ResponsiveContainer width="100%" height={horizontal ? Math.max(140, datos.length * 44 + 40) : 240}>
      <BarChart data={datos} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 18, right: 30, left: horizontal ? 8 : -18, bottom: 0 }}>
        {!horizontal && <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.4} />}
        {horizontal ? <><XAxis type="number" hide /><YAxis type="category" dataKey="nombre" width={120} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} /></>
          : <><XAxis dataKey="nombre" tick={{ fontSize: 11 }} interval={0} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} /></>}
        <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey={a} name={nomA} fill={colA} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={40}><LabelList dataKey={a} position={horizontal ? 'right' : 'top'} style={{ fontSize: 11 }} /></Bar>
        <Bar dataKey={b} name={nomB} fill={colB} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={40}><LabelList dataKey={b} position={horizontal ? 'right' : 'top'} style={{ fontSize: 11 }} /></Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Tabla({ columnas, filas, alto = 420 }) {
  if (!filas.length) return <Vacio texto="Sin registros este mes." />;
  return (
    <div className="overflow-x-auto" style={{ maxHeight: alto }}>
      <table className="w-full text-sm">
        <thead className="bg-[#1e395e] text-white text-xs sticky top-0"><tr className="text-left">
          {columnas.map((c) => <th key={c.k} className={`px-3 py-2 font-medium ${c.cls || ''}`}>{c.t}</th>)}
        </tr></thead>
        <tbody>{filas.map((r, i) => (
          <tr key={r.id || i} className="border-t align-top">
            {columnas.map((c) => <td key={c.k} className={`px-3 py-2 ${c.cls || ''}`}>{c.f ? c.f(r) : r[c.k]}</td>)}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function Acciones({ r, onEditar, onBorrar }) {
  if (!r.puede_editar) return null;
  return (
    <span className="whitespace-nowrap">
      <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onEditar(r)}><Pencil className="h-3.5 w-3.5" /></Button>
      <Button size="icon" variant="ghost" className="h-7 w-7 text-red-600" onClick={() => onBorrar(r)}><Trash2 className="h-3.5 w-3.5" /></Button>
    </span>
  );
}

function BotonNuevo({ meta, onClick, texto, testid }) {
  if (!meta.puede_registrar) return null;
  return <Button className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" onClick={onClick} data-testid={testid}><Plus className="h-4 w-4 mr-1.5" /> {texto}</Button>;
}

/* ---------------- R1 Decomisos ---------------- */
export function TableroDecomisos({ meta, eccpMeta, mes, sucursal, area }) {
  const [tipo, setTipo] = useState('');
  const [rango, setRango] = useState('');
  const [nuevo, setNuevo] = useState(false);
  const { d, cargando, cargar } = useTablero('/eccp/tablero/decomisos', { mes, sucursal, area, tipo, rango });
  if (!d) return cargando ? <Cargando /> : <Vacio texto="No se pudo cargar el tablero." />;
  const filas = d.detalle.flatMap((r) => r.productos.map((p, i) => ({ ...p, id: `${r.id}-${i}`, r })));
  return (
    <div className={`space-y-4 ${cargando ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="flex flex-wrap gap-2 items-end">
          <div className="space-y-1 w-[200px]"><label className="text-xs text-muted-foreground">Tipo de decomiso</label>
            <Selector value={tipo} onChange={setTipo}><option value="">Todos</option>{eccpMeta?.decomiso_tipos?.map((t) => <option key={t}>{t}</option>)}</Selector></div>
          <div className="flex rounded-lg border overflow-hidden h-10">
            {[['', 'Todos'], ['mayor', 'Mayor a L 100'], ['menor', 'Hasta L 100']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setRango(k)} className={`px-3 text-sm ${rango === k ? 'bg-[#1e395e] text-white' : 'hover:bg-muted/50'}`}>{l}</button>))}
          </div>
        </div>
        <BotonNuevo meta={meta} onClick={() => setNuevo(true)} texto="Registrar decomiso" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Tarjeta titulo="Cantidad de decomisos por área"><BarrasH datos={d.por_area} /></Tarjeta>
        <Tarjeta titulo="Incidentes por colaborador"><BarrasH datos={d.por_colaborador} /></Tarjeta>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4">
        <Tarjeta titulo={`Histórico de decomisos ${mes.slice(0, 4)}`}><Historico datos={d.historico} mes={mes} /></Tarjeta>
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
          <Indicador valor={fmtL(d.total)} label="Total decomisos" color={VERDE} />
          <Indicador valor={d.cantidad} label="Cantidad de decomisos" sub={`${d.unidades} unidades`} />
        </div>
      </div>
      <Tarjeta titulo={`Detalle · ${mesTexto(mes)}`} className="p-0 overflow-hidden">
        <Tabla filas={filas} columnas={[
          { k: 'dia', t: 'Día', f: (x) => fechaCorta(x.r.fecha) }, { k: 'suc', t: 'Tienda', f: (x) => nombreSucursal(meta, x.r.sucursal), cls: 'whitespace-nowrap' },
          { k: 'area', t: 'Área', f: (x) => x.r.area }, { k: 'caj', t: 'Colaborador', f: (x) => x.r.cajero_nombre, cls: 'whitespace-nowrap' },
          { k: 'fac', t: '# Factura', f: (x) => x.r.factura || '—' }, { k: 'cantidad', t: 'Cant.', cls: 'text-right' },
          { k: 'nombre', t: 'Descripción del producto', cls: 'min-w-[240px]' }, { k: 'total', t: 'Valor', f: (x) => fmtL(x.total), cls: 'text-right whitespace-nowrap' },
          { k: 'tipo', t: 'Tipo', f: (x) => x.r.tipo },
        ]} />
      </Tarjeta>
      <DecomisoDialog open={nuevo} onOpenChange={setNuevo} meta={meta} em={eccpMeta} onGuardado={cargar} />
    </div>
  );
}

/* ---------------- R2 Quejas ---------------- */
export function TableroQuejas({ meta, mes, sucursal, area }) {
  const [relevantes, setRelevantes] = useState(false);
  const { d, cargando } = useTablero('/eccp/tablero/quejas', { mes, sucursal, area, relevantes });
  if (!d) return cargando ? <Cargando /> : <Vacio texto="No se pudo cargar el tablero." />;
  return (
    <div className={`space-y-4 ${cargando ? 'opacity-60' : ''}`}>
      <div className="flex rounded-lg border overflow-hidden h-10 w-fit">
        {[[false, 'Todas'], [true, 'Solo relevantes']].map(([k, l]) => (
          <button key={l} type="button" onClick={() => setRelevantes(k)} className={`px-3 text-sm ${relevantes === k ? 'bg-[#1e395e] text-white' : 'hover:bg-muted/50'}`}>{l}</button>))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.4fr_260px] gap-4">
        <Tarjeta titulo="Quejas por área"><BarrasH datos={d.por_area} /></Tarjeta>
        <Tarjeta titulo={`Histórico de quejas ${mes.slice(0, 4)}`}><Historico datos={d.historico} mes={mes} /></Tarjeta>
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
          <Indicador valor={d.total} label="Número de quejas" sub={`${d.relevantes} relevantes`} color={ROJO} />
          <Indicador valor={d.pendientes} label="Por investigar" color="#ec9032" />
        </div>
      </div>
      <Tarjeta titulo={`Detalle · ${mesTexto(mes)}`} className="p-0 overflow-hidden">
        <Tabla filas={d.detalle} columnas={[
          { k: 'fecha', t: 'Fecha', f: (r) => fechaCorta(r.fecha), cls: 'whitespace-nowrap' }, { k: 'hora', t: 'Hora', f: (r) => r.hora || '—' },
          { k: 'suc', t: 'Tienda', f: (r) => nombreSucursal(meta, r.sucursal), cls: 'whitespace-nowrap' }, { k: 'area', t: 'Área', f: (r) => r.area || '—' },
          { k: 'descripcion', t: 'Queja · observación', cls: 'min-w-[320px]' }, { k: 'res', t: 'Resultado', f: (r) => <ResultadoChip r={r} meta={meta} /> },
        ]} />
      </Tarjeta>
    </div>
  );
}

/* ---------------- R5 Caritas ---------------- */
export function TableroCaritas({ mes, sucursal }) {
  const { d, cargando } = useTablero('/eccp/tablero/caritas', { mes, sucursal });
  if (!d) return cargando ? <Cargando /> : <Vacio texto="No se pudo cargar el tablero." />;
  const tend = d.tendencia.map((t) => ({ ...t, label: MESES_CORTO[+t.mes.slice(5) - 1] }));
  const conPct = tend.filter((t) => t.pct != null);
  const minPct = conPct.length ? Math.floor(Math.min(...conPct.map((t) => t.pct)) - 1) : 90;
  const dona = [{ n: 'Cara feliz', v: d.felices }, { n: 'Cara triste', v: d.tristes }];
  const mesN = (t) => (t ? `${MESES_CORTO[+t.mes.slice(5) - 1]} (${t.pct.toFixed(2)} %)` : '—');
  return (
    <div className={`space-y-4 ${cargando ? 'opacity-60' : ''}`}>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Indicador valor={fmtN(d.felices)} label="Cantidad carita feliz" sub={pctVar(d.var_felices)} color={VERDE} />
        <Indicador valor={fmtN(d.tristes)} label="Cantidad carita triste" sub={pctVar(d.var_tristes)} color={ROJO} />
        <Indicador valor={fmtN(d.total)} label="Total de caritas" sub={d.pct != null ? `${d.pct.toFixed(2)} % felices` : null} />
        <Indicador valor={d.adicionales != null ? `${d.adicionales >= 0 ? '+' : ''}${fmtN(d.adicionales)}` : '—'} label="Caritas vs mes anterior" sub={pctVar(d.var_total)} color={CELESTE} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[2fr_1fr] gap-4">
        <Tarjeta titulo="Tendencia mensual de caritas">
          {!conPct.length ? <Vacio /> : (
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart data={conPct} margin={{ top: 20, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.4} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="f" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="t" orientation="right" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip /><Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="f" dataKey="felices" name="Cara feliz" fill={VERDE} radius={[4, 4, 0, 0]} maxBarSize={36}><LabelList dataKey="felices" position="top" style={{ fontSize: 10 }} /></Bar>
                <Line yAxisId="t" dataKey="tristes" name="Cara triste" stroke={ROJO} strokeWidth={2} dot={{ r: 3 }}><LabelList dataKey="tristes" position="top" style={{ fontSize: 10, fill: ROJO }} /></Line>
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </Tarjeta>
        <Tarjeta titulo="Porcentaje del mes">
          {!d.total ? <Vacio /> : (
            <div className="relative">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart><Pie data={dona} dataKey="v" nameKey="n" innerRadius={60} outerRadius={85} startAngle={90} endAngle={-270}>
                  <Cell fill={VERDE} /><Cell fill={ROJO} /></Pie><Tooltip /></PieChart>
              </ResponsiveContainer>
              <p className="absolute inset-0 grid place-items-center font-heading text-2xl font-semibold pointer-events-none">{d.pct?.toFixed(2)} %</p>
            </div>
          )}
          <div className="text-sm space-y-1 mt-2">
            <p className="flex justify-between"><span className="text-muted-foreground">Promedio cara feliz</span><b>{d.promedio != null ? `${d.promedio.toFixed(2)} %` : '—'}</b></p>
            <p className="flex justify-between"><span className="text-muted-foreground">Mejor mes</span><b>{mesN(d.mejor)}</b></p>
            <p className="flex justify-between"><span className="text-muted-foreground">Peor mes</span><b>{mesN(d.peor)}</b></p>
          </div>
        </Tarjeta>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Tarjeta titulo="Por sucursal" className="p-0 overflow-hidden">
          <Tabla filas={d.por_sucursal} alto={300} columnas={[
            { k: 'nombre', t: 'Sucursal' }, { k: 'felices', t: 'Cara feliz', f: (r) => fmtN(r.felices), cls: 'text-right' },
            { k: 'tristes', t: 'Cara triste', cls: 'text-right' }, { k: 'pct', t: '% feliz', f: (r) => (r.pct != null ? `${r.pct.toFixed(2)} %` : '—'), cls: 'text-right' },
          ]} />
        </Tarjeta>
        <Tarjeta titulo="Tendencia del % de cara feliz">
          {!conPct.length ? <Vacio /> : (
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={conPct} margin={{ top: 20, right: 16, left: -10, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.4} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis domain={[minPct, 100]} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} unit=" %" />
                <Tooltip formatter={(v) => [`${v} %`, 'Cara feliz']} />
                <Line dataKey="pct" stroke={CELESTE} strokeWidth={2} dot={{ r: 3 }}><LabelList dataKey="pct" position="top" style={{ fontSize: 10 }} formatter={(v) => `${v}%`} /></Line>
              </LineChart>
            </ResponsiveContainer>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}

/* ---------------- Registros sencillos (activación y soporte) ---------------- */
export function RegistroSimpleDialog({ clase, open, onOpenChange, meta, eccpMeta, registro, onGuardado }) {
  const base = clase === 'activacion'
    ? { area: 'Caja', responsable: '', etiquetas: 0, lanyard: 0, observacion: '' }
    : { area: '', tipo: eccpMeta?.soporte_tipos?.[0] || '', camaras: 1, costo: 0, descripcion: '' };
  const [f, setF] = useState({});
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    if (open) setF(registro ? { ...registro } : { fecha: meta.hoy, sucursal: meta.ve_todas ? meta.sucursales[0].id : meta.mi_sucursal, ...base });
  }, [open, registro]); // eslint-disable-line
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const num = (k) => (e) => set(k, e.target.value === '' ? '' : Number(e.target.value));
  const guardar = async () => {
    setGuardando(true);
    try {
      const datos = { ...f };
      ['etiquetas', 'lanyard', 'camaras', 'costo'].forEach((k) => { if (k in datos) datos[k] = Number(datos[k] || 0); });
      if (registro) await api.put(`/eccp/registro/${clase}/${registro.id}`, datos);
      else await api.post(`/eccp/registro/${clase}`, datos);
      toast.success('Guardado'); onGuardado(); onOpenChange(false);
    } catch (e) {
      const det = e?.response?.data?.detail;
      toast.error(typeof det === 'string' ? det : 'Revisa los datos');
    } finally { setGuardando(false); }
  };
  if (!eccpMeta || !f.fecha) return null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl">
        <DialogHeader><DialogTitle>{clase === 'activacion' ? 'Activación de productos' : 'Trabajo de soporte técnico'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Fecha"><Input type="date" value={f.fecha} max={meta.hoy} onChange={(e) => set('fecha', e.target.value)} className="h-10" /></Campo>
          <Campo label="Sucursal"><Selector value={f.sucursal} disabled={!meta.ve_todas} onChange={(v) => set('sucursal', v)}>{meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</Selector></Campo>
          {clase === 'activacion' ? <>
            <Campo label="Área"><Selector value={f.area} onChange={(v) => set('area', v)}>{eccpMeta.activacion_areas.map((a) => <option key={a}>{a}</option>)}</Selector></Campo>
            <Campo label="Responsable"><Input value={f.responsable} onChange={(e) => set('responsable', e.target.value)} className="h-10" placeholder="Usuario o nombre" data-testid="activacion-responsable" /></Campo>
            <Campo label="Etiquetas magnéticas"><Input type="number" min={0} value={f.etiquetas} onChange={num('etiquetas')} className="h-10" data-testid="activacion-etiquetas" /></Campo>
            <Campo label="Dispositivos lanyard"><Input type="number" min={0} value={f.lanyard} onChange={num('lanyard')} className="h-10" /></Campo>
            <Campo label="Observación (opcional)" className="col-span-2"><Textarea rows={2} value={f.observacion} onChange={(e) => set('observacion', e.target.value)} /></Campo>
          </> : <>
            <Campo label="Tipo de trabajo"><Selector value={f.tipo} onChange={(v) => set('tipo', v)}>{eccpMeta.soporte_tipos.map((a) => <option key={a}>{a}</option>)}</Selector></Campo>
            <Campo label="Área o lugar"><Input value={f.area} onChange={(e) => set('area', e.target.value)} className="h-10" placeholder="Ej. Caja / pasillo 8" data-testid="soporte-area" /></Campo>
            <Campo label="Cámaras"><Input type="number" min={0} value={f.camaras} onChange={num('camaras')} className="h-10" /></Campo>
            <Campo label="Costo (L)"><Input type="number" min={0} step="0.01" value={f.costo} onChange={num('costo')} className="h-10" /></Campo>
            <Campo label="Descripción del trabajo" className="col-span-2"><Textarea rows={3} value={f.descripcion} onChange={(e) => set('descripcion', e.target.value)} data-testid="soporte-descripcion" /></Campo>
          </>}
        </div>
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button className="rounded-xl bg-[#1e395e] text-white" disabled={guardando} onClick={guardar} data-testid={`${clase}-guardar`}>{guardando && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} Guardar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function useEdicion(clase, cargar) {
  const [dlg, setDlg] = useState({ open: false, registro: null });
  const borrar = async (r) => {
    const ok = await confirmar({
      tipo: 'danger', titulo: '¿Eliminar registro?', mensaje: <>Se quitará el registro del <b>{fechaCorta(r.fecha)}</b>.</>,
      textoConfirmar: 'Eliminar', textoCargando: 'Eliminando…', textoExito: 'Registro eliminado', accion: () => api.delete(`/eccp/registro/${clase}/${r.id}`),
    });
    if (ok) cargar();
  };
  return { dlg, setDlg, borrar };
}

/* ---------------- R6 Activación ---------------- */
export function TableroActivacion({ meta, eccpMeta, mes, sucursal }) {
  const { d, cargando, cargar } = useTablero('/eccp/tablero/activacion', { mes, sucursal });
  const { dlg, setDlg, borrar } = useEdicion('activacion', cargar);
  if (!d) return cargando ? <Cargando /> : <Vacio texto="No se pudo cargar el tablero." />;
  return (
    <div className={`space-y-4 ${cargando ? 'opacity-60' : ''}`}>
      <div className="flex justify-end"><BotonNuevo meta={meta} onClick={() => setDlg({ open: true, registro: null })} texto="Registrar activación" testid="activacion-nuevo" /></div>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr_240px] gap-4">
        <Tarjeta titulo="Etiqueta magnética y lanyard por sucursal"><BarrasDobles datos={d.por_sucursal} a="etiquetas" b="lanyard" colA={AZUL} colB={CELESTE} nomA="Etiqueta magnética" nomB="Dispositivo lanyard" horizontal /></Tarjeta>
        <Tarjeta titulo="Etiqueta magnética y lanyard por área"><BarrasDobles datos={d.por_area} a="etiquetas" b="lanyard" colA={AZUL} colB={CELESTE} nomA="Etiqueta magnética" nomB="Dispositivo lanyard" /></Tarjeta>
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
          <Indicador valor={d.etiquetas} label="Etiqueta magnética" sub={variacion(d.etiquetas, d.etiquetas_ant)} />
          <Indicador valor={d.lanyard} label="Dispositivo lanyard" sub={variacion(d.lanyard, d.lanyard_ant)} color={CELESTE} />
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.6fr] gap-4">
        <Tarjeta titulo="Total dispositivos por responsable"><BarrasH datos={d.por_responsable} /></Tarjeta>
        <Tarjeta titulo={`Registros · ${mesTexto(mes)}`} className="p-0 overflow-hidden">
          <Tabla filas={d.detalle} alto={360} columnas={[
            { k: 'f', t: 'Día', f: (r) => fechaCorta(r.fecha) }, { k: 's', t: 'Tienda', f: (r) => nombreSucursal(meta, r.sucursal) },
            { k: 'area', t: 'Área' }, { k: 'responsable', t: 'Responsable' }, { k: 'etiquetas', t: 'Etiq.', cls: 'text-right' }, { k: 'lanyard', t: 'Lanyard', cls: 'text-right' },
            { k: 'a', t: '', f: (r) => <Acciones r={r} onEditar={(x) => setDlg({ open: true, registro: x })} onBorrar={borrar} /> },
          ]} />
        </Tarjeta>
      </div>
      <RegistroSimpleDialog clase="activacion" open={dlg.open} registro={dlg.registro} meta={meta} eccpMeta={eccpMeta}
        onOpenChange={(v) => setDlg((x) => ({ ...x, open: v }))} onGuardado={cargar} />
    </div>
  );
}

/* ---------------- R7 Etiquetas ---------------- */
export function TableroEtiquetas({ mes, sucursal }) {
  const { d, cargando } = useTablero('/eccp/tablero/etiquetas', { mes, sucursal });
  if (!d) return cargando ? <Cargando /> : <Vacio texto="No se pudo cargar el tablero." />;
  return (
    <div className={`space-y-4 ${cargando ? 'opacity-60' : ''}`}>
      <p className="text-sm text-muted-foreground flex items-center gap-1.5">
        Sale de las {d.auditorias} auditorías de etiquetas del mes.
        <Link to="/auditoria-etiquetas" className="text-[#00a5df] inline-flex items-center gap-1 hover:underline">Ir a Auditoría de etiquetas <ExternalLink className="h-3.5 w-3.5" /></Link>
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.3fr_240px] gap-4">
        <Tarjeta titulo="Bien y mal etiquetado por sucursal"><BarrasDobles datos={d.por_sucursal} a="bien" b="mal" colA={VERDE} colB={ROJO} nomA="Bien etiquetado" nomB="Mal etiquetado" horizontal /></Tarjeta>
        <Tarjeta titulo="Bien y mal etiquetado por departamento"><BarrasDobles datos={d.por_departamento} a="bien" b="mal" colA={VERDE} colB={ROJO} nomA="Bien etiquetado" nomB="Mal etiquetado" /></Tarjeta>
        <div className="grid grid-cols-2 lg:grid-cols-1 gap-4">
          <Indicador valor={d.bien} label="Bien etiquetado" color={VERDE} />
          <Indicador valor={d.mal} label="Mal etiquetado" color={ROJO}
            sub={d.mal ? `${d.precio_incorrecto} precio · ${d.sin_etiqueta} sin etiqueta · ${d.deterioradas} deterioradas` : null} />
        </div>
      </div>
    </div>
  );
}

/* ---------------- R8 Soporte técnico ---------------- */
export function TableroSoporte({ meta, eccpMeta, mes, sucursal }) {
  const { d, cargando, cargar } = useTablero('/eccp/tablero/soporte', { mes, sucursal });
  const { dlg, setDlg, borrar } = useEdicion('soporte', cargar);
  if (!d) return cargando ? <Cargando /> : <Vacio texto="No se pudo cargar el tablero." />;
  return (
    <div className={`space-y-4 ${cargando ? 'opacity-60' : ''}`}>
      <div className="flex justify-end"><BotonNuevo meta={meta} onClick={() => setDlg({ open: true, registro: null })} texto="Registrar trabajo" testid="soporte-nuevo" /></div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Indicador valor={d.asistencias} label="Número de asistencias" />
        <Indicador valor={fmtL(d.costo)} label="Total costo" color={VERDE} />
        <Indicador valor={d.camaras} label="Cámaras atendidas" color={CELESTE} />
        <Tarjeta titulo="Tipo de trabajo">{!d.por_tipo.length ? <p className="text-sm text-muted-foreground">—</p> : d.por_tipo.map((t) => (<p key={t.nombre} className="flex justify-between text-sm py-0.5"><span>{t.nombre}</span><b>{t.n}</b></p>))}</Tarjeta>
      </div>
      <Tarjeta titulo="Cantidad de cámaras por sucursal"><Columnas datos={d.camaras_por_sucursal} /></Tarjeta>
      <Tarjeta titulo={`Trabajos · ${mesTexto(mes)}`} className="p-0 overflow-hidden">
        <Tabla filas={d.detalle} columnas={[
          { k: 'f', t: 'Día', f: (r) => fechaCorta(r.fecha), cls: 'whitespace-nowrap' }, { k: 's', t: 'Tienda', f: (r) => nombreSucursal(meta, r.sucursal), cls: 'whitespace-nowrap' },
          { k: 'area', t: 'Área' }, { k: 'tipo', t: 'Tipo' }, { k: 'descripcion', t: 'Descripción del trabajo', cls: 'min-w-[300px]' },
          { k: 'camaras', t: 'Cám.', cls: 'text-right' }, { k: 'costo', t: 'Costo', f: (r) => fmtL(r.costo), cls: 'text-right whitespace-nowrap' },
          { k: 'a', t: '', f: (r) => <Acciones r={r} onEditar={(x) => setDlg({ open: true, registro: x })} onBorrar={borrar} /> },
        ]} />
      </Tarjeta>
      <RegistroSimpleDialog clase="soporte" open={dlg.open} registro={dlg.registro} meta={meta} eccpMeta={eccpMeta}
        onOpenChange={(v) => setDlg((x) => ({ ...x, open: v }))} onGuardado={cargar} />
    </div>
  );
}

/* ---------------- R10 Novedades ---------------- */
function NovedadDialog({ open, onOpenChange, meta, mes, novedad, onGuardado }) {
  const [f, setF] = useState({ titulo: '', sucursal: '', items: [] });
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    if (!open) return;
    setF(novedad
      ? { titulo: novedad.titulo, sucursal: novedad.sucursal, items: novedad.items.map((x) => ({ texto: x.texto, foto_id: x.foto?.id, k: Math.random() })) }
      : { titulo: '', sucursal: meta.ve_todas ? '' : meta.mi_sucursal, items: [{ texto: '', k: Math.random() }] });
  }, [open, novedad, meta]);
  const setItem = (k, campo, v) => setF((x) => ({ ...x, items: x.items.map((it) => (it.k === k ? { ...it, [campo]: v } : it)) }));
  const foto = async (k, file) => {
    try { const { blob, dataUrl } = await compressImage(file); setF((x) => ({ ...x, items: x.items.map((it) => (it.k === k ? { ...it, blob, url: dataUrl, foto_id: undefined } : it)) })); }
    catch (e) { toast.error('No se pudo leer la foto'); }
  };
  const guardar = async () => {
    setGuardando(true);
    try {
      const fd = new FormData(); let n = 0;
      const items = f.items.map((it) => {
        if (it.blob) { fd.append('fotos', it.blob, `foto${n + 1}.jpg`); return { texto: it.texto, nueva: n++ }; }
        return { texto: it.texto, foto_id: it.foto_id };
      });
      fd.append('data', JSON.stringify({ id: novedad?.id, titulo: f.titulo, mes, sucursal: f.sucursal, items }));
      await api.post('/eccp/novedades', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Novedad guardada'); onGuardado(); onOpenChange(false);
    } catch (e) { toast.error(e?.response?.data?.detail || 'No se pudo guardar'); }
    finally { setGuardando(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl w-[calc(100vw-1rem)] max-h-[92vh] overflow-y-auto rounded-2xl">
        <DialogHeader><DialogTitle>{novedad ? 'Editar novedad' : `Nueva novedad · ${mesTexto(mes)}`}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-3">
          <Campo label="Título"><Input value={f.titulo} onChange={(e) => setF((x) => ({ ...x, titulo: e.target.value }))} className="h-10" placeholder="Ej. Proyecto de antenas H1 y H2" data-testid="novedad-titulo" /></Campo>
          <Campo label="Sucursal"><Selector value={f.sucursal} disabled={!meta.ve_todas} onChange={(v) => setF((x) => ({ ...x, sucursal: v }))}>
            {meta.ve_todas && <option value="">Todas</option>}{meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</Selector></Campo>
        </div>
        <div className="space-y-3 mt-1">
          {f.items.map((it) => (
            <div key={it.k} className="flex gap-3 rounded-xl border p-3">
              <label className="h-24 w-32 shrink-0 rounded-lg border-2 border-dashed grid place-items-center cursor-pointer overflow-hidden text-muted-foreground hover:bg-muted/50">
                {it.url ? <img src={it.url} alt="" className="h-full w-full object-cover" />
                  : it.foto_id ? <FotoApi url={`/eccp/novedades/${novedad.id}/foto/${it.foto_id}`} className="h-full w-full object-cover" />
                    : <span className="text-[11px] text-center"><Camera className="h-5 w-5 mx-auto" />Foto</span>}
                <input type="file" accept="image/*" className="hidden" onChange={(e) => { if (e.target.files[0]) foto(it.k, e.target.files[0]); e.target.value = ''; }} />
              </label>
              <Textarea value={it.texto} onChange={(e) => setItem(it.k, 'texto', e.target.value)} rows={3} placeholder="Qué se ve en la foto" className="flex-1" />
              <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-red-600" disabled={f.items.length === 1}
                onClick={() => setF((x) => ({ ...x, items: x.items.filter((y) => y.k !== it.k) }))}><X className="h-4 w-4" /></Button>
            </div>
          ))}
          {f.items.length < 12 && <Button variant="outline" size="sm" onClick={() => setF((x) => ({ ...x, items: [...x.items, { texto: '', k: Math.random() }] }))}><Plus className="h-4 w-4 mr-1" /> Agregar foto</Button>}
        </div>
        <div className="flex justify-end gap-2 mt-2">
          <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button className="rounded-xl bg-[#1e395e] text-white" disabled={guardando} onClick={guardar} data-testid="novedad-guardar">{guardando && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} Guardar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function TableroNovedades({ meta, mes, sucursal }) {
  const [items, setItems] = useState(null);
  const [dlg, setDlg] = useState({ open: false, novedad: null });
  const cargar = useCallback(() => {
    api.get('/eccp/novedades', { params: { mes, ...(sucursal ? { sucursal } : {}) } }).then(({ data }) => setItems(data)).catch(() => setItems([]));
  }, [mes, sucursal]);
  useEffect(() => { cargar(); }, [cargar]);
  const borrar = async (n) => {
    const ok = await confirmar({
      tipo: 'danger', titulo: '¿Eliminar novedad?', mensaje: <>Se quitará <b>{n.titulo}</b>.</>,
      textoConfirmar: 'Eliminar', textoCargando: 'Eliminando…', textoExito: 'Novedad eliminada', accion: () => api.delete(`/eccp/novedades/${n.id}`),
    });
    if (ok) cargar();
  };
  if (!items) return <Cargando />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><BotonNuevo meta={meta} onClick={() => setDlg({ open: true, novedad: null })} texto="Agregar novedad" testid="novedad-nueva" /></div>
      {!items.length && <Tarjeta><Vacio texto={`Sin novedades en ${mesTexto(mes)}.`} /></Tarjeta>}
      {items.map((n) => (
        <Tarjeta key={n.id}>
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="font-heading text-lg font-semibold uppercase">{n.titulo}</h3>
              <p className="text-xs text-muted-foreground">{n.sucursal ? nombreSucursal(meta, n.sucursal) : 'Todas las tiendas'} · {n.creado_por_nombre}</p>
            </div>
            {n.puede_editar && <span>
              <Button size="sm" variant="outline" className="h-8" onClick={() => setDlg({ open: true, novedad: n })}><Pencil className="h-3.5 w-3.5 mr-1" /> Editar</Button>
              <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600" onClick={() => borrar(n)}><Trash2 className="h-4 w-4" /></Button></span>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {n.items.map((it, i) => (
              <figure key={i} className="rounded-xl border overflow-hidden">
                {it.foto && <FotoApi url={`/eccp/novedades/${n.id}/foto/${it.foto.id}`} className="w-full aspect-[4/3] object-cover" />}
                {it.texto && <figcaption className="p-3 text-sm">{it.texto}</figcaption>}
              </figure>
            ))}
          </div>
        </Tarjeta>
      ))}
      <NovedadDialog open={dlg.open} novedad={dlg.novedad} meta={meta} mes={mes} onOpenChange={(v) => setDlg((x) => ({ ...x, open: v }))} onGuardado={cargar} />
    </div>
  );
}
