// Tableros ECCP con el acomodo del Power BI «REPORTERIA.pbix» del departamento
// y los colores corporativos de HERCO: páginas de 1280×720 con los visuales en la misma
// posición, filtros desplegables arriba, pestañas abajo y filtro cruzado al
// tocar una barra (como en Power BI). Los datos llegan por renglón desde
// /eccp/datos/{reporte} y todo se agrupa aquí en el navegador.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Maximize2, Minimize2, Plus, RotateCcw, List } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, AreaChart, Area, PieChart, Pie, Cell, LabelList, Legend, CartesianGrid,
} from 'recharts';
import api from '@/lib/api';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DecomisoDialog } from './DecomisosTab';
import { TableroNovedades, RegistroSimpleDialog, useEdicion, Tabla, Acciones } from './TablerosExtra';
import { MESES, MESES_CORTO, fechaCorta, fmtL, nombreSucursal } from './comunes';

/* ---------------------------- Tema HERCO (marca) ---------------------------- */
const T = {
  lienzo: '#EEF2F7', visual: '#FFFFFF', barra: '#1e395e', borde: '#E2E8F0', rejilla: '#EEF2F7',
  texto: '#1e395e', texto2: '#334155', texto3: '#64748B',
  colores: ['#00a5df', '#ec9032', '#1e395e', '#fed300', '#712146', '#3cbef6', '#16a34a', '#8a8b8b'],
  fuente: 'inherit',
};
const ANCHO = 1280;
const ALTO = 720;
const fmt = (n) => Number(n || 0).toLocaleString('es-HN', { maximumFractionDigits: 2 });

// Barras de verde (menos) a rojo (más), como el formato condicional del .pbix
const gradiente = (v, min, max) => {
  const t = max > min ? (v - min) / (max - min) : 0;
  const a = [22, 163, 74]; const b = [220, 38, 38];
  return `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(',')})`;
};

/* --------------------------------- Páginas --------------------------------- */
// Posiciones y campos tomados de cada página del .pbix (Report/Layout).
const cuenta = (nombre) => ({ fn: 'count', nombre });
const suma = (campo, nombre, formato) => ({ fn: 'sum', campo, nombre, formato });

const PAGINAS = [
  {
    id: 'decomisos', tab: 'Decomiso', registrar: 'decomiso',
    titulo: { x: 908, y: 0, w: 372, h: 59, t: 'Reporte de Decomisos', u: true },
    filtros: [
      { tipo: 'fecha', x: 9, y: 29, w: 182, h: 87 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 88 },
      { campo: 'area', t: 'Area', x: 377, y: 28, w: 207, h: 88 }, { campo: 'tipo', t: 'Tipo de Decomiso', x: 590, y: 28, w: 208, h: 90 },
      { campo: 'mayor', t: 'Monto', x: 918, y: 62, w: 286, h: 66, mosaico: true },
    ],
    restablecer: { x: 805, y: 28, w: 111, h: 90 },
    visuales: [
      { id: 'd1', tipo: 'columnas', x: 9, y: 134, w: 339, h: 236, t: 'Cantidad Decomisos por Area', cat: 'area', m: [cuenta('Cantidad Decomisos')], gradiente: true },
      { id: 'd3', tipo: 'barras', x: 356, y: 134, w: 300, h: 236, t: 'Incidente por colaborador', cat: 'colaborador', m: [cuenta('Incidentes')] },
      { id: 'd2', tipo: 'historico', x: 664, y: 134, w: 343, h: 236, t: 'Histórico de Decomisos', m: [cuenta('Decomisos')] },
      { id: 'd4', tipo: 'tarjeta', x: 1013, y: 134, w: 266, h: 115, t: 'Total Costo', m: suma('total', 'Total Costo', 'L'), arriba: true },
      { id: 'd5', tipo: 'tarjeta', x: 1029, y: 251, w: 236, h: 97, t: 'Cantidad de Decomisos', m: cuenta() },
      {
        id: 'd6', tipo: 'tabla', x: 0, y: 380, w: 1258, h: 319,
        cols: [['dia', 'Día', 'dia'], ['sucursal', 'Sucursal'], ['area', 'Area'], ['colaborador', 'Nombre'], ['factura', '# FACTURA'],
          ['producto', 'Descripcion del producto', null, 420], ['total', 'Total Costo', 'L'], ['tipo', 'Tipo de Decomiso']],
      },
    ],
  },
  {
    id: 'quejas', tab: 'Reporte de Quejas',
    titulo: { x: 935, y: 14, w: 345, h: 101, t: 'Reporte de Quejas', b: true, u: true },
    filtros: [
      { tipo: 'fecha', x: 9, y: 29, w: 182, h: 87 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 87 },
      { campo: 'area', t: 'Area', x: 378, y: 28, w: 206, h: 87 }, { campo: 'relevante', t: 'Relevantes', x: 585, y: 28, w: 163, h: 87 },
      { campo: 'tipo', t: 'Tipo de Queja', x: 749, y: 28, w: 163, h: 87 },
    ],
    visuales: [
      { id: 'q1', tipo: 'barras', x: 9, y: 130, w: 571, h: 256, t: 'Cantidad de Quejas por Area', cat: 'area', m: [cuenta('Quejas')] },
      { id: 'q2', tipo: 'columnas', x: 600, y: 130, w: 440, h: 256, t: 'Cantidad de Quejas por Sucursal', cat: 'sucursal', m: [cuenta('Quejas')] },
      { id: 'q3', tipo: 'tarjeta', x: 1055, y: 183, w: 211, h: 108, t: 'Quejas', m: cuenta(), arriba: true },
      { id: 'q4', tipo: 'tabla', x: 16, y: 408, w: 1263, h: 311, cols: [['dia', 'Día', 'dia'], ['hora', 'Hora'], ['sucursal', 'Sucursal'], ['queja', 'Queja', null, 470], ['observacion', 'Observación Responsable/Área', null, 360]] },
    ],
  },
  {
    id: 'cliente', tab: 'Asistencia al cliente por CCTV',
    titulo: { x: 665, y: 9, w: 573, h: 63, t: 'Asistencia de cliente por CCTV', b: true, u: true },
    filtros: [{ tipo: 'fecha', x: 9, y: 29, w: 182, h: 87 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 88 }, { campo: 'area', t: 'Area', x: 378, y: 28, w: 206, h: 87 }],
    visuales: [
      { id: 'c1', tipo: 'tarjeta', x: 781, y: 73, w: 340, h: 151, t: 'Asistencias', m: cuenta() },
      { id: 'c2', tipo: 'barras', x: 9, y: 128, w: 575, h: 179, t: 'Cantidad de Asistencias de CCTV por Sucursal', cat: 'sucursal', m: [cuenta('Asistencias')] },
      { id: 'c3', tipo: 'barras', x: 640, y: 276, w: 613, h: 225, t: 'Asistencia por colaborador', cat: 'responsable', m: [cuenta('Asistencias')] },
      { id: 'c4', tipo: 'columnas', x: 9, y: 322, w: 573, h: 179, t: 'Cantidad de Asistencias de CCTV por Area', cat: 'area', m: [cuenta('Asistencias')] },
      { id: 'c5', tipo: 'tabla', x: 10, y: 521, w: 1228, h: 183, cols: [['dia', 'Día', 'dia'], ['sucursal', 'Sucursal'], ['area', 'Area'], ['descripcion', 'Descripcion de Incidente', null, 620], ['responsable', 'Responsable']] },
    ],
  },
  {
    id: 'colaborador', tab: 'Asistencia al Colaborador',
    titulo: { x: 665, y: 10, w: 573, h: 105, t: 'Asistencia al colaborador por CCTV', b: true, u: true },
    filtros: [{ tipo: 'fecha', x: 9, y: 29, w: 182, h: 87 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 88 }, { campo: 'area', t: 'Area', x: 377, y: 28, w: 207, h: 88 }],
    visuales: [
      { id: 'b1', tipo: 'barras', x: 9, y: 130, w: 593, h: 211, t: 'Cantidad de asistencia por sucursal', cat: 'sucursal', m: [cuenta('Asistencias')] },
      { id: 'b2', tipo: 'tarjeta', x: 854, y: 130, w: 194, h: 93, t: 'Asistencias', m: cuenta() },
      { id: 'b3', tipo: 'barras', x: 623, y: 232, w: 639, h: 281, t: 'Asistencia por colaborador', cat: 'responsable', m: [cuenta('Asistencias')] },
      { id: 'b4', tipo: 'columnas', x: 9, y: 341, w: 598, h: 171, t: 'Cantidad de asistencia por Area', cat: 'area', m: [cuenta('Asistencias')] },
      { id: 'b5', tipo: 'tabla', x: 9, y: 526, w: 1227, h: 194, cols: [['dia', 'Día', 'dia'], ['hora', 'Hora'], ['area', 'Area'], ['sucursal', 'Sucursal'], ['descripcion', 'Descripción del Hito', null, 560], ['responsable', 'Responsable']] },
    ],
  },
  {
    id: 'caritas', tab: 'Reporte de Caras',
    titulo: { x: 609, y: 28, w: 632, h: 93, t: 'REPORTE DE CARITAS POR SUCURSAL', b: true, size: 24 },
    filtros: [{ tipo: 'fecha', x: 9, y: 28, w: 183, h: 88 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 88 }],
    visuales: [
      { id: 'k1', tipo: 'columnas', x: 9, y: 148, w: 893, h: 299, t: 'Feliz y Triste por Sucursal', cat: 'sucursal', m: [suma('feliz', 'Feliz'), suma('triste', 'Triste')] },
      { id: 'k2', tipo: 'tarjeta', x: 925, y: 136, w: 308, h: 170, t: 'Cantidad Cara Feliz', m: suma('feliz') },
      { id: 'k3', tipo: 'tarjeta', x: 926, y: 307, w: 286, h: 173, t: 'Suma de Triste', m: suma('triste') },
      { id: 'k4', tipo: 'pastel', x: 9, y: 458, w: 893, h: 236, t: 'Feliz y Triste', m: [suma('feliz', 'Feliz'), suma('triste', 'Triste')] },
    ],
  },
  {
    id: 'activacion', tab: 'Activación de Producto', registrar: 'activacion',
    titulo: { x: 663, y: 29, w: 582, h: 63, t: 'Activación de Producto', b: true },
    filtros: [{ tipo: 'fecha', x: 9, y: 29, w: 182, h: 87 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 88 }, { campo: 'area', t: 'Area', x: 377, y: 28, w: 207, h: 88 }],
    visuales: [
      { id: 'a1', tipo: 'columnas', x: 9, y: 131, w: 574, h: 270, t: 'Cantidad de Etiqueta Magnetica y Cantidad de Dispositivo Lanyard por Sucursal', cat: 'sucursal', m: [suma('etiquetas', 'Etiqueta Magnetica'), suma('lanyard', 'Dispositivo Lanyard')] },
      { id: 'a2', tipo: 'tarjeta', x: 799, y: 178, w: 398, h: 148, t: 'Etiqueta Magnetica', m: suma('etiquetas'), arriba: true },
      { id: 'a3', tipo: 'tarjeta', x: 799, y: 396, w: 398, h: 148, t: 'Dispositivo Lanyard', m: suma('lanyard'), arriba: true },
      { id: 'a4', tipo: 'barras', x: 10, y: 411, w: 575, h: 270, t: 'Etiqueta Magnetica y Dispositivo Lanyard por Area', cat: 'area', m: [suma('etiquetas', 'Etiqueta Magnetica'), suma('lanyard', 'Dispositivo Lanyard')] },
    ],
  },
  {
    id: 'etiquetas', tab: 'Etiqueta',
    titulo: { x: 835, y: 3, w: 372, h: 81, t: 'Reporte de Etiquetas', b: true, u: true },
    filtros: [{ tipo: 'fecha', x: 15, y: 20, w: 158, h: 64 }, { campo: 'sucursal', t: 'Sucursal', x: 173, y: 20, w: 164, h: 64 }, { campo: 'area', t: 'Area', x: 338, y: 20, w: 171, h: 64 }],
    visuales: [
      { id: 'e1', tipo: 'columnas', x: 15, y: 132, w: 680, h: 226, t: 'Bien etiquetado y Mal Etiquetado por Sucursal', cat: 'sucursal', m: [suma('bien', 'Bien etiquetado'), suma('mal', 'Mal Etiquetado')] },
      { id: 'e2', tipo: 'tarjeta', x: 835, y: 213, w: 372, h: 187, t: 'Bien etiquetado', m: suma('bien') },
      { id: 'e3', tipo: 'columnas', x: 15, y: 400, w: 680, h: 226, t: 'Bien etiquetado y Mal Etiquetado por Area', cat: 'area', m: [suma('bien', 'Bien etiquetado'), suma('mal', 'Mal Etiquetado')] },
      { id: 'e4', tipo: 'tarjeta', x: 835, y: 419, w: 372, h: 187, t: 'Mal Etiquetado', m: suma('mal') },
    ],
  },
  {
    id: 'soporte', tab: 'Soporte', registrar: 'soporte',
    titulo: { x: 604, y: 28, w: 676, h: 100, t: 'Reporte de Soporte de Camaras', b: true, u: true },
    filtros: [{ tipo: 'fecha', x: 9, y: 29, w: 182, h: 87 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 88 }],
    visuales: [
      { id: 's1', tipo: 'barras', x: 9, y: 128, w: 775, h: 153, t: 'Cantidad de Camaras por Sucursal', cat: 'sucursal', m: [suma('camaras', 'Cámaras')] },
      { id: 's2', tipo: 'tarjeta', x: 813, y: 167, w: 359, h: 98, t: 'Asistencia Tecnica', m: suma('camaras') },
      { id: 's3', tipo: 'tarjeta', x: 813, y: 281, w: 359, h: 126, t: 'Costo', m: suma('costo', 'Costo', 'L') },
      { id: 's4', tipo: 'columnas', x: 50, y: 299, w: 574, h: 150, t: 'Tipo de Instalación', cat: 'tipo', m: [suma('camaras', 'Cámaras')] },
      { id: 's5', tipo: 'tabla', x: 39, y: 473, w: 1240, h: 235, cols: [['dia', 'Día', 'dia'], ['sucursal', 'Sucursal'], ['area', 'Area'], ['tipo', 'Tipo de Instalación'], ['descripcion', 'Descripcion del trabajo', null, 560], ['costo', 'Costo', 'L']] },
    ],
  },
  {
    id: 'no_asistencia', tab: 'No Asistencia',
    titulo: { x: 624, y: 28, w: 573, h: 70, t: 'No Asistencia', b: true, u: true },
    filtros: [{ tipo: 'fecha', x: 9, y: 29, w: 182, h: 87 }, { campo: 'sucursal', t: 'Sucursal', x: 192, y: 28, w: 184, h: 88 }, { campo: 'area', t: 'Area', x: 378, y: 28, w: 206, h: 87 }],
    visuales: [
      { id: 'n1', tipo: 'tarjeta', x: 650, y: 105, w: 572, h: 150, t: 'No asistencias', m: cuenta(), arriba: true },
      { id: 'n2', tipo: 'barras', x: 9, y: 128, w: 575, h: 179, t: 'Cantidad de NO Asistencias por Sucursal', cat: 'sucursal', m: [cuenta('No asistencias')] },
      { id: 'n3', tipo: 'barras', x: 640, y: 276, w: 613, h: 225, t: 'No Asistencia por colaborador', cat: 'responsable', m: [cuenta('No asistencias')] },
      { id: 'n4', tipo: 'columnas', x: 9, y: 322, w: 573, h: 179, t: 'Cantidad de NO Asistencias por Area', cat: 'area', m: [cuenta('No asistencias')] },
      { id: 'n5', tipo: 'tabla', x: 10, y: 521, w: 1228, h: 183, cols: [['dia', 'Día', 'dia'], ['sucursal', 'Sucursal'], ['area', 'Area'], ['descripcion', 'Descripcion de Incidente', null, 760]] },
    ],
  },
  { id: 'novedades', tab: 'Novedades', libre: true },
];

/* ------------------------------- Agrupación ------------------------------- */
const medir = (filas, m) => (m.fn === 'count' ? filas.length : filas.reduce((s, r) => s + (Number(r[m.campo]) || 0), 0));

// «CLIENTE», «Cliente» y «Cliente » cuentan como el mismo nombre (igual que Power BI)
const llave = (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v ?? 'Sin dato');

function agrupar(filas, cat, medidas) {
  const g = new Map();
  filas.forEach((r) => {
    const k = llave(r[cat]);
    if (!g.has(k)) g.set(k, { nombre: typeof r[cat] === 'string' ? r[cat].trim() : (r[cat] ?? 'Sin dato'), rs: [] });
    g.get(k).rs.push(r);
  });
  return [...g.values()]
    .map(({ nombre, rs }) => Object.fromEntries([['nombre', nombre], ...medidas.map((m, i) => [`m${i}`, medir(rs, m)])]))
    .sort((a, b) => b.m0 - a.m0);
}

/* ------------------------------- Visuales ------------------------------- */
// Histórico del año (como el de Power BI): cuenta por mes con los filtros de la página;
// el mes elegido se marca y al tocar un punto se cambia de mes.
function Historico({ v, filas, mes, hoy, onMes, ancho, alto, cargando }) {
  const anio = mes.slice(0, 4);
  const ultimo = hoy && hoy.slice(0, 4) === anio ? Number(hoy.slice(5, 7)) : 12;
  const datos = useMemo(() => {
    const n = {};
    filas.forEach((r) => { n[r.mes] = (n[r.mes] || 0) + 1; });
    return MESES_CORTO.slice(0, ultimo).map((nombre, i) => {
      const m = `${anio}-${String(i + 1).padStart(2, '0')}`;
      return { nombre, mes: m, m0: n[m] || 0 };
    });
  }, [filas, anio, ultimo]);
  const h = alto - 40;
  const etiqueta = { fill: T.texto, fontSize: 13, fontWeight: 800 };
  const porCol = (ancho - 40) / Math.max(1, datos.length);
  const tickX = { ...ejeTick, fontSize: Math.max(11, Math.min(14, porCol / 2.6)) };
  if (cargando && !filas.length) return <Marco v={v}><p className="h-full grid place-items-center text-sm" style={{ color: T.texto3 }}>Cargando…</p></Marco>;
  return (
    <Marco v={v}>
      <AreaChart width={ancho - 2} height={h} data={datos} margin={{ top: 24, right: 16, left: -12, bottom: 4 }}
        onClick={(e) => { const d = datos.find((x) => x.nombre === e?.activeLabel); if (d) onMes(d.mes); }} data-testid="pbi-historico">
        <defs>
          <linearGradient id="pbi-hist-a" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={T.colores[0]} stopOpacity={0.45} />
            <stop offset="100%" stopColor={T.colores[0]} stopOpacity={0.03} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={T.rejilla} />
        <XAxis dataKey="nombre" tick={tickX} axisLine={{ stroke: T.borde }} tickLine={false} interval={0} />
        <YAxis tick={ejeTick} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip {...tooltipStyle} formatter={(x) => [fmt(x), 'Decomisos']} />
        <Area type="monotone" dataKey="m0" name="Decomisos" stroke={T.colores[0]} strokeWidth={2.5} fill="url(#pbi-hist-a)" isAnimationActive={false} cursor="pointer"
          dot={(p) => {
            const elegido = p.payload.mes === mes;
            // El clic va en el punto (con área amplia): el lienzo escalado confunde la posición del ratón de recharts
            return (
              <g key={p.index} onClick={(e) => { e.stopPropagation(); onMes(p.payload.mes); }} style={{ cursor: 'pointer' }} data-testid={`pbi-hist-${p.payload.mes}`}>
                <circle cx={p.cx} cy={p.cy} r={14} fill="transparent" />
                <circle cx={p.cx} cy={p.cy} r={elegido ? 7 : 4} fill={elegido ? T.colores[1] : '#FFFFFF'} stroke={elegido ? T.colores[1] : T.colores[0]} strokeWidth={2.5} />
              </g>
            );
          }}>
          <LabelList dataKey="m0" position="top" offset={10} style={etiqueta} formatter={fmt} />
        </Area>
      </AreaChart>
    </Marco>
  );
}

const ejeTick = { fill: T.texto2, fontSize: 14, fontWeight: 600, fontFamily: T.fuente };
const tooltipStyle = {
  contentStyle: { background: '#FFFFFF', border: `1px solid ${T.borde}`, borderRadius: 10, boxShadow: '0 8px 24px rgba(30,57,94,0.15)', color: T.texto, fontFamily: T.fuente, fontSize: 15, padding: '8px 12px' },
  itemStyle: { color: T.texto, padding: 0 }, labelStyle: { color: T.texto, fontWeight: 700, marginBottom: 2 },
};
const recortar = (t, n) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : t);
const tarjetaCss = { background: T.visual, border: `1px solid ${T.borde}`, borderRadius: 12, boxShadow: '0 1px 2px rgba(30,57,94,0.06), 0 4px 14px rgba(30,57,94,0.06)' };
const leyenda = { fontSize: 14, fontWeight: 600, color: T.texto2, paddingBottom: 4 };

function Marco({ v, children, sinTitulo }) {
  return (
    <div className="h-full w-full flex flex-col overflow-hidden" style={tarjetaCss}>
      {!sinTitulo && v.t && (
        <div className="flex items-center gap-2 px-3 pt-2.5 pb-1 shrink-0 min-w-0">
          <span className="h-4 w-1 rounded-full shrink-0" style={{ background: T.colores[0] }} />
          <p className="truncate font-bold" style={{ fontSize: 16, color: T.texto }} title={v.t}>{v.t}</p>
        </div>
      )}
      <div className="flex-1 min-h-0">{children}</div>
    </div>
  );
}

// Degradado vertical u horizontal para cada serie (barras con más cuerpo)
function Degradados({ id, horizontal, n }) {
  return (
    <defs>
      {T.colores.slice(0, n).map((c, i) => (
        <linearGradient key={i} id={`${id}-${i}`} x1="0" y1="0" x2={horizontal ? '1' : '0'} y2={horizontal ? '0' : '1'}>
          <stop offset="0%" stopColor={c} stopOpacity={horizontal ? 0.75 : 1} />
          <stop offset="100%" stopColor={c} stopOpacity={horizontal ? 1 : 0.7} />
        </linearGradient>
      ))}
    </defs>
  );
}

function Grafico({ v, filas, sel, onSel, ancho, alto }) {
  const datos = useMemo(() => agrupar(filas, v.cat, v.m), [filas, v]);
  const activo = sel && sel.vid === v.id ? sel.valor : null;
  const opacidad = (d) => (activo == null || d.nombre === activo ? 1 : 0.25);
  const clic = (d) => d && onSel(v, d.nombre ?? d.payload?.nombre);
  const min = Math.min(...datos.map((d) => d.m0)); const max = Math.max(...datos.map((d) => d.m0));
  const gid = `pbi-${v.id}`;
  const color = (d, i) => (v.gradiente ? gradiente(d.m0, min, max) : `url(#${gid}-${i})`);
  const varias = v.m.length > 1;
  const h = alto - 40;
  if (!datos.length) return <Marco v={v}><p className="h-full grid place-items-center text-sm" style={{ color: T.texto3 }}>Sin datos</p></Marco>;
  const etiqueta = { fill: T.texto, fontSize: 14, fontWeight: 800 };
  const porCol = (ancho - 40) / Math.max(1, datos.length);
  const tickX = { ...ejeTick, fontSize: Math.max(11.5, Math.min(14, porCol / 4.6)) };
  const cabeX = (t) => recortar(t, Math.max(5, Math.floor(porCol / (tickX.fontSize * 0.62))));

  if (v.tipo === 'barras') {
    const fila = varias ? 44 : 32;
    const altoTotal = Math.max(h - 4, datos.length * fila + (varias ? 40 : 12));
    const anchoEje = Math.min(210, Math.max(80, ...datos.map((d) => String(d.nombre).length * 8)));
    return (
      <Marco v={v}>
        <div className="overflow-y-auto pbi-scroll" style={{ height: h }}>
          <BarChart width={ancho - 10} height={altoTotal} data={datos} layout="vertical" margin={{ left: 4, right: 56, top: 2, bottom: 2 }} barCategoryGap="22%">
            <Degradados id={gid} horizontal n={v.m.length} />
            <XAxis type="number" hide />
            <YAxis type="category" dataKey="nombre" width={anchoEje} tick={ejeTick} tickFormatter={(t) => recortar(t, 26)} axisLine={false} tickLine={false} interval={0} />
            <Tooltip cursor={{ fill: 'rgba(0,165,223,0.06)' }} {...tooltipStyle} formatter={(x) => fmt(x)} />
            {varias && <Legend wrapperStyle={leyenda} verticalAlign="top" align="left" iconType="circle" iconSize={8} />}
            {v.m.map((m, i) => (
              <Bar key={i} dataKey={`m${i}`} name={m.nombre} fill={T.colores[i]} radius={[0, 6, 6, 0]} background={{ fill: '#F3F6FA', radius: 6 }}
                onClick={clic} cursor="pointer" isAnimationActive={false}>
                {datos.map((d) => <Cell key={d.nombre} fill={color(d, i)} fillOpacity={opacidad(d)} />)}
                <LabelList dataKey={`m${i}`} position="right" style={etiqueta} formatter={fmt} />
              </Bar>
            ))}
          </BarChart>
        </div>
      </Marco>
    );
  }
  if (v.tipo === 'area') {
    return (
      <Marco v={v}>
        <AreaChart width={ancho - 2} height={h} data={datos} margin={{ top: 24, right: 26, left: -4, bottom: 4 }}
          onClick={(e) => e?.activeLabel != null && onSel(v, e.activeLabel)}>
          <defs>
            <linearGradient id={`${gid}-a`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={T.colores[0]} stopOpacity={0.45} />
              <stop offset="100%" stopColor={T.colores[0]} stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={T.rejilla} />
          <XAxis dataKey="nombre" tick={tickX} tickFormatter={cabeX} axisLine={{ stroke: T.borde }} tickLine={false} interval={0} />
          <YAxis tick={ejeTick} axisLine={false} tickLine={false} allowDecimals={false} />
          <Tooltip {...tooltipStyle} formatter={(x) => fmt(x)} />
          <Area type="monotone" dataKey="m0" name={v.m[0].nombre} stroke={T.colores[0]} strokeWidth={2.5} fill={`url(#${gid}-a)`} isAnimationActive={false} cursor="pointer"
            dot={(p) => <circle key={p.index} cx={p.cx} cy={p.cy} r={activo === p.payload.nombre ? 7 : 4} fill="#FFFFFF" stroke={T.colores[0]} strokeWidth={2.5} />}>
            <LabelList dataKey="m0" position="top" offset={10} style={etiqueta} formatter={fmt} />
          </Area>
        </AreaChart>
      </Marco>
    );
  }
  // columnas
  return (
    <Marco v={v}>
      <BarChart width={ancho - 2} height={h} data={datos} margin={{ top: varias ? 4 : 24, right: 12, left: -2, bottom: 4 }} barCategoryGap="24%" barGap={3}>
        <Degradados id={gid} n={v.m.length} />
        <CartesianGrid vertical={false} stroke={T.rejilla} />
        <XAxis dataKey="nombre" tick={tickX} tickFormatter={cabeX} axisLine={{ stroke: T.borde }} tickLine={false} interval={0} />
        <YAxis tick={ejeTick} axisLine={false} tickLine={false} allowDecimals={false} tickFormatter={fmt} />
        <Tooltip cursor={{ fill: 'rgba(0,165,223,0.06)' }} {...tooltipStyle} formatter={(x) => fmt(x)} />
        {varias && <Legend wrapperStyle={leyenda} verticalAlign="top" align="right" iconType="circle" iconSize={8} height={26} />}
        {v.m.map((m, i) => (
          <Bar key={i} dataKey={`m${i}`} name={m.nombre} fill={T.colores[i]} radius={[6, 6, 0, 0]} onClick={clic} cursor="pointer" maxBarSize={56} isAnimationActive={false}>
            {datos.map((d) => <Cell key={d.nombre} fill={color(d, i)} fillOpacity={opacidad(d)} />)}
            <LabelList dataKey={`m${i}`} position="top" style={etiqueta} formatter={fmt} />
          </Bar>
        ))}
      </BarChart>
    </Marco>
  );
}

// Dona con el total al centro y el porcentaje en cada parte
function Pastel({ v, filas, ancho, alto }) {
  const datos = v.m.map((m) => ({ nombre: m.nombre, valor: medir(filas, m) }));
  const total = datos.reduce((s, d) => s + d.valor, 0);
  if (!total) return <Marco v={v}><p className="h-full grid place-items-center text-sm" style={{ color: T.texto3 }}>Sin datos</p></Marco>;
  const h = alto - 34;
  const radio = Math.min(h - 30, ancho / 2.4) / 2;
  return (
    <Marco v={v}>
      <div className="h-full flex items-center">
        <div className="relative shrink-0" style={{ width: radio * 2 + 150, height: h }}>
          <PieChart width={radio * 2 + 150} height={h}>
            <Pie data={datos} dataKey="valor" nameKey="nombre" cx="50%" cy="50%" innerRadius={radio * 0.62} outerRadius={radio} paddingAngle={1.5} cornerRadius={4}
              isAnimationActive={false} stroke="none" labelLine={false}
              label={({ percent, x, y, textAnchor }) => <text x={x} y={y} textAnchor={textAnchor} fill={T.texto} fontSize={15} fontWeight={800}>{`${(percent * 100).toFixed(1)}%`}</text>}>
              {datos.map((d, i) => <Cell key={d.nombre} fill={T.colores[i]} />)}
            </Pie>
            <Tooltip {...tooltipStyle} formatter={(x) => fmt(x)} />
          </PieChart>
          <div className="absolute inset-0 grid place-items-center pointer-events-none text-center">
            <div><p className="font-heading font-bold leading-none" style={{ fontSize: Math.max(16, radio / 3.2), color: T.texto }}>{fmt(total)}</p>
              <p style={{ fontSize: 14, fontWeight: 600, color: T.texto2 }}>Total</p></div>
          </div>
        </div>
        <div className="flex-1 space-y-3 pr-4">
          {datos.map((d, i) => (
            <div key={d.nombre}>
              <div className="flex items-center justify-between gap-2" style={{ fontSize: 16, fontWeight: 600, color: T.texto }}>
                <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: T.colores[i] }} />{d.nombre}</span>
                <b>{fmt(d.valor)}</b>
              </div>
              <div className="h-2 rounded-full mt-1.5 overflow-hidden" style={{ background: '#EEF2F7' }}>
                <div className="h-full rounded-full" style={{ width: `${(d.valor * 100) / total}%`, background: T.colores[i] }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Marco>
  );
}

function Tarjeta({ v, filas, alto, color }) {
  const valor = filas.length ? medir(filas, v.m) : null;
  const texto = valor == null ? '(En blanco)' : v.m.formato === 'L' ? fmtL(valor) : fmt(valor);
  const grande = Math.max(26, Math.min(54, alto / 2.6, (v.w || 300) / (texto.length * 0.66)));
  return (
    <div className="h-full w-full flex flex-col justify-center px-4 relative overflow-hidden" style={tarjetaCss}>
      <span className="absolute left-0 top-0 bottom-0 w-1.5" style={{ background: color }} />
      <span className="absolute -right-6 -top-6 h-24 w-24 rounded-full" style={{ background: color, opacity: 0.08 }} />
      <p className="truncate uppercase font-semibold tracking-wide mb-1.5" style={{ fontSize: 14, color: T.texto2 }}>{v.t}</p>
      <p className="font-heading font-bold leading-none truncate" style={{ fontSize: grande, color: valor == null ? T.texto3 : T.texto }}>{texto}</p>
    </div>
  );
}

function TablaPBI({ v, filas, elegida, onFila }) {
  const [orden, setOrden] = useState(null);
  const lista = useMemo(() => {
    if (!orden) return filas;
    const [k, dir] = orden;
    return [...filas].sort((a, b) => (a[k] > b[k] ? dir : a[k] < b[k] ? -dir : 0));
  }, [filas, orden]);
  const celda = (r, [k, , f]) => (f === 'dia' ? fechaCorta(r[k]) : f === 'L' ? fmtL(r[k]) : r[k]);
  const visibles = lista.slice(0, 500);
  return (
    <div className="h-full w-full overflow-auto pbi-scroll" style={tarjetaCss}>
      <table className="w-full border-collapse" style={{ fontSize: 15, color: T.texto }}>
        <thead className="sticky top-0 z-[1]" style={{ background: T.barra, color: '#FFFFFF' }}>
          <tr>{v.cols.map(([k, t, f, w]) => (
            <th key={k} onClick={() => setOrden((o) => [k, o && o[0] === k ? -o[1] : 1])}
              className={`px-3 py-2 font-semibold cursor-pointer select-none ${f === 'L' ? 'text-right' : 'text-left'}`}
              style={{ minWidth: w || undefined, whiteSpace: 'nowrap' }}>
              {t}{orden && orden[0] === k ? (orden[1] > 0 ? ' ▲' : ' ▼') : ''}
            </th>))}</tr>
        </thead>
        <tbody>
          {visibles.map((r, i) => (
            <tr key={i} onClick={() => onFila?.(r)} className="cursor-pointer hover:bg-[#E6F6FC] transition-opacity" data-testid="pbi-fila"
              style={r === elegida
                ? { background: '#D6F0FB', boxShadow: `inset 4px 0 0 ${T.colores[0]}`, fontWeight: 700, borderBottom: `1px solid ${T.rejilla}` }
                : { background: i % 2 ? '#F7F9FC' : '#FFFFFF', opacity: elegida ? 0.4 : 1, borderBottom: `1px solid ${T.rejilla}` }}>
              {v.cols.map((c) => <td key={c[0]} className={`px-3 py-1.5 align-top ${c[2] === 'L' ? 'text-right whitespace-nowrap font-semibold' : ''}`}>{celda(r, c)}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot className="sticky bottom-0" style={{ background: '#E6EDF6' }}>
          <tr>
            {v.cols.map(([k, , f], i) => (
              <td key={k} className={`px-3 py-2 font-bold whitespace-nowrap ${f === 'L' ? 'text-right' : ''}`}>
                {i === 0 ? `Total · ${fmt(filas.length)}` : f === 'L' ? fmtL(filas.reduce((s, r) => s + (Number(r[k]) || 0), 0)) : ''}
              </td>))}
          </tr>
        </tfoot>
      </table>
      {lista.length > visibles.length && <p className="px-3 py-1.5" style={{ fontSize: 14, color: T.texto2 }}>Se muestran 500 de {fmt(lista.length)} renglones; filtra para ver menos.</p>}
    </div>
  );
}

/* ------------------------------- Filtros ------------------------------- */
function mesesDisponibles(hoy) {
  const [ay, am] = (hoy || '2026-01').split('-').map(Number);
  const anios = [];
  for (let y = ay; y >= 2025; y -= 1) {
    const ms = [];
    for (let m = (y === ay ? am : 12); m >= (y === 2025 ? 12 : 1); m -= 1) ms.push(`${y}-${String(m).padStart(2, '0')}`);
    anios.push([y, ms]);
  }
  return anios;
}

const estiloSelect = { background: '#F7F9FC', color: T.texto, border: '1px solid #CBD5E1', borderRadius: 8, fontFamily: T.fuente, fontSize: 16, fontWeight: 700 };

function Segmentador({ f, valor, opciones, onCambio, meses }) {
  const titulo = f.tipo === 'fecha' ? 'Año · Mes' : f.t;
  return (
    <div className={`h-full w-full px-3 flex flex-col justify-center ${f.mosaico ? 'py-1' : 'py-2'}`} style={tarjetaCss}>
      <p className={`truncate uppercase font-semibold tracking-wide ${f.mosaico ? 'mb-1' : 'mb-1.5'}`} style={{ fontSize: f.mosaico ? 11.5 : 13, color: T.texto2 }}>{titulo}</p>
      {f.mosaico ? (
        <div className="flex gap-1.5 h-7">
          {opciones.map((o) => (
            <button key={o} type="button" onClick={() => onCambio(valor === o ? '' : o)} className="flex-1 px-1 truncate rounded-lg font-semibold transition-colors"
              style={{ fontSize: 14, border: `1px solid ${valor === o ? T.barra : '#CBD5E1'}`, background: valor === o ? T.barra : '#F7F9FC', color: valor === o ? '#FFFFFF' : T.texto }}>{o}</button>
          ))}
        </div>
      ) : f.tipo === 'fecha' ? (
        <select value={valor} onChange={(e) => onCambio(e.target.value)} className="w-full h-10 px-2 outline-none cursor-pointer" style={estiloSelect} data-testid="pbi-fecha">
          {meses.map(([y, ms]) => (
            <optgroup key={y} label={String(y)}>
              {ms.map((m) => <option key={m} value={m}>{`${y} · ${MESES[+m.slice(5) - 1]}`}</option>)}
            </optgroup>
          ))}
        </select>
      ) : (
        <select value={valor} onChange={(e) => onCambio(e.target.value)} className="w-full h-10 px-2 outline-none cursor-pointer" style={estiloSelect} data-testid={`pbi-filtro-${f.campo}`}>
          <option value="">Todas</option>
          {opciones.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      )}
    </div>
  );
}

/* -------------------------- Lienzo que se ajusta -------------------------- */
function useAncho(ref) {
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ref]);
  return w;
}

function RegistrosDialog({ clase, open, onOpenChange, meta, eccpMeta, mes, onCambio }) {
  const [filas, setFilas] = useState([]);
  const cargar = useCallback(() => {
    if (!open) return;
    api.get(`/eccp/tablero/${clase}`, { params: { mes } }).then(({ data }) => setFilas(data.detalle || [])).catch(() => setFilas([]));
  }, [clase, mes, open]);
  useEffect(() => { cargar(); }, [cargar]);
  const recargar = () => { cargar(); onCambio(); };
  const { dlg, setDlg, borrar } = useEdicion(clase, recargar);
  const cols = clase === 'activacion'
    ? [{ k: 'f', t: 'Día', f: (r) => fechaCorta(r.fecha) }, { k: 's', t: 'Tienda', f: (r) => nombreSucursal(meta, r.sucursal) }, { k: 'area', t: 'Área' },
      { k: 'responsable', t: 'Responsable' }, { k: 'etiquetas', t: 'Etiq.', cls: 'text-right' }, { k: 'lanyard', t: 'Lanyard', cls: 'text-right' }]
    : [{ k: 'f', t: 'Día', f: (r) => fechaCorta(r.fecha) }, { k: 's', t: 'Tienda', f: (r) => nombreSucursal(meta, r.sucursal) }, { k: 'area', t: 'Área' },
      { k: 'tipo', t: 'Tipo' }, { k: 'camaras', t: 'Cám.', cls: 'text-right' }, { k: 'costo', t: 'Costo', f: (r) => fmtL(r.costo), cls: 'text-right whitespace-nowrap' }];
  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl rounded-2xl">
          <DialogHeader><DialogTitle>{clase === 'activacion' ? 'Activaciones' : 'Trabajos de soporte'} del mes</DialogTitle></DialogHeader>
          <Tabla filas={filas} alto={480} columnas={[...cols, { k: 'a', t: '', f: (r) => <Acciones r={r} onEditar={(x) => setDlg({ open: true, registro: x })} onBorrar={borrar} /> }]} />
        </DialogContent>
      </Dialog>
      <RegistroSimpleDialog clase={clase} open={dlg.open} registro={dlg.registro} meta={meta} eccpMeta={eccpMeta}
        onOpenChange={(v) => setDlg((x) => ({ ...x, open: v }))} onGuardado={recargar} />
    </>
  );
}

/* ------------------------------- Principal ------------------------------- */
export default function PowerBI({ meta }) {
  const [pagId, setPagId] = useState('decomisos');
  const pag = PAGINAS.find((p) => p.id === pagId);
  const meses = useMemo(() => mesesDisponibles(meta?.hoy), [meta]);
  const [mes, setMes] = useState(() => (meta?.hoy || '').slice(0, 7));
  const [filtros, setFiltros] = useState({});
  const [sel, setSel] = useState(null);
  const [datos, setDatos] = useState({ filas: [], cargando: true, error: false });
  const [anioFilas, setAnioFilas] = useState({ filas: [], cargando: false });
  const [eccpMeta, setEccpMeta] = useState(null);
  const [dlg, setDlg] = useState(null); // 'nuevo' | 'lista'
  const [version, setVersion] = useState(0);
  const caja = useRef(null);
  const ancho = useAncho(caja);

  useEffect(() => { api.get('/eccp/meta').then(({ data }) => setEccpMeta(data)).catch(() => {}); }, []);
  useEffect(() => { setFiltros({}); setSel(null); }, [pagId]);
  useEffect(() => { setSel(null); }, [mes, filtros]);
  useEffect(() => {
    if (pag.libre) return undefined;
    let vivo = true;
    setDatos((d) => ({ ...d, cargando: true }));
    api.get(`/eccp/datos/${pag.id}`, { params: { mes } })
      .then(({ data }) => vivo && setDatos({ filas: data.filas, cargando: false, error: false }))
      .catch(() => vivo && setDatos({ filas: [], cargando: false, error: true }));
    return () => { vivo = false; };
  }, [pag, mes, version]);
  const anioSel = mes.slice(0, 4);
  const conHistorico = pag.visuales?.some((v) => v.tipo === 'historico');
  useEffect(() => {
    if (!conHistorico) return undefined;
    let vivo = true;
    setAnioFilas((d) => ({ ...d, cargando: true }));
    api.get(`/eccp/datos-anio/${pag.id}`, { params: { mes: `${anioSel}-01` } })
      .then(({ data }) => vivo && setAnioFilas({ filas: data.filas, cargando: false }))
      .catch(() => vivo && setAnioFilas({ filas: [], cargando: false }));
    return () => { vivo = false; };
  }, [pag, conHistorico, anioSel, version]);

  // Filtros de la página (desplegables) y filtro cruzado (barra tocada)
  const filtradas = useMemo(() => datos.filas.filter((r) => Object.entries(filtros).every(([k, v]) => !v || r[k] === v)), [datos.filas, filtros]);
  const filasDe = useCallback((v) => {
    if (!sel || sel.vid === v.id) return filtradas;
    if (sel.fila) return filtradas.filter((r) => r === sel.fila); // renglón de la tabla
    return filtradas.filter((r) => llave(r[sel.campo]) === llave(sel.valor));
  }, [filtradas, sel]);
  const filasHistorico = useMemo(() => anioFilas.filas.filter((r) => Object.entries(filtros).every(([k, v]) => !v || r[k] === v)
    && (!sel || sel.fila || !(sel.campo in r) || llave(r[sel.campo]) === llave(sel.valor))), [anioFilas.filas, filtros, sel]);
  const mesesValidos = useMemo(() => new Set(meses.flatMap(([, ms]) => ms)), [meses]);
  const opcionesDe = (campo) => [...new Set(datos.filas.filter((r) => Object.entries(filtros).every(([k, v]) => k === campo || !v || r[k] === v)).map((r) => r[campo]))].filter((x) => x != null && x !== '').sort();
  const tocar = (v, valor) => setSel((s) => (valor == null || (s && s.vid === v.id && s.valor === valor) ? null : { vid: v.id, campo: v.cat, valor }));
  const tocarFila = (v, r) => setSel((s) => (s && s.vid === v.id && s.fila === r ? null : { vid: v.id, fila: r }));
  const restablecer = () => { setFiltros({}); setSel(null); };

  // Pantalla completa (toda la página, para que los formularios sigan viéndose encima)
  const [completa, setCompleta] = useState(false);
  const enPantalla = useRef(false);
  const entrar = () => { enPantalla.current = false; setCompleta(true); document.documentElement.requestFullscreen?.().catch(() => {}); };
  const salir = () => { setCompleta(false); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); };
  useEffect(() => {
    if (!completa) return undefined;
    const alCambiar = () => { if (document.fullscreenElement) enPantalla.current = true; else if (enPantalla.current) setCompleta(false); };
    const alTeclear = (e) => { if (e.key === 'Escape' && !document.fullscreenElement && !document.querySelector('[role=dialog]')) setCompleta(false); };
    document.addEventListener('fullscreenchange', alCambiar);
    document.addEventListener('keydown', alTeclear);
    const antes = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('fullscreenchange', alCambiar); document.removeEventListener('keydown', alTeclear); document.body.style.overflow = antes; };
  }, [completa]);
  useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); }, []);
  const [altoVentana, setAltoVentana] = useState(window.innerHeight);
  useEffect(() => { const r = () => setAltoVentana(window.innerHeight); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);

  const movil = ancho > 0 && ancho < 640;
  const escala = !ancho ? 0 : completa ? Math.min(ancho / ANCHO, (altoVentana - 96) / ALTO) : ancho / ANCHO;

  const pieza = (cosa) => {
    // Cada elemento del lienzo: posición del .pbix, o uno debajo del otro en el teléfono
    const { x, y, w, h } = cosa.caja;
    const altoMovil = cosa.altoMovil || Math.max(150, Math.min(h, 340));
    const estilo = movil ? { position: 'relative', width: '100%', height: altoMovil } : { position: 'absolute', left: x, top: y, width: w, height: h, padding: 5 };
    const aw = movil ? ancho - 16 : w - 10; const ah = movil ? altoMovil : h - 10;
    return <div key={cosa.key} style={estilo} onClick={(e) => e.stopPropagation()}>{cosa.render(aw, ah)}</div>;
  };

  const piezas = pag.libre ? [] : [
    {
      key: 'titulo', caja: pag.titulo, altoMovil: 56,
      render: () => (
        <div className="h-full w-full flex flex-col items-center justify-start text-center overflow-hidden pt-1">
          <p className="font-heading font-bold" style={{ fontSize: movil ? 22 : Math.min(38, (pag.titulo.size || 28) * 1.35, (pag.titulo.w - 16) / (pag.titulo.t.length * 0.56)), color: T.texto, lineHeight: 1.15 }}>{pag.titulo.t}</p>
          <span className="mt-2 h-1 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${T.colores[0]}, ${T.colores[3]})` }} />
        </div>
      ),
    },
    ...pag.filtros.map((f) => ({
      key: `f-${f.campo || 'fecha'}`, caja: f, altoMovil: 74,
      render: () => (
        <Segmentador f={f} meses={meses} opciones={f.campo ? opcionesDe(f.campo) : []}
          valor={f.tipo === 'fecha' ? mes : filtros[f.campo] || ''}
          onCambio={(v) => (f.tipo === 'fecha' ? setMes(v) : setFiltros((x) => ({ ...x, [f.campo]: v })))} />
      ),
    })),
    ...(pag.restablecer ? [{
      key: 'restablecer', caja: pag.restablecer, altoMovil: 48,
      render: () => (
        <button type="button" onClick={restablecer} className="h-full w-full flex flex-col items-center justify-center gap-1 font-semibold hover:bg-[#E6F6FC] transition-colors" style={{ ...tarjetaCss, color: T.texto, fontSize: 16 }} data-testid="pbi-restablecer">
          <RotateCcw className="h-7 w-7" /> Restablecer
        </button>
      ),
    }] : []),
    ...pag.visuales.map((v) => ({
      key: v.id, caja: v, altoMovil: v.tipo === 'tarjeta' ? 110 : v.tipo === 'tabla' ? 420 : undefined,
      render: (aw, ah) => {
        const filas = filasDe(v);
        if (v.tipo === 'tarjeta') {
          const n = pag.visuales.filter((x) => x.tipo === 'tarjeta').indexOf(v);
          return <Tarjeta v={v} filas={filas} alto={ah} color={[T.colores[0], T.colores[1], T.colores[3], T.colores[4]][n] || T.colores[0]} />;
        }
        if (v.tipo === 'tabla') return <TablaPBI v={v} filas={filas} elegida={sel && sel.vid === v.id ? sel.fila : null} onFila={(r) => tocarFila(v, r)} />;
        if (v.tipo === 'pastel') return <Pastel v={v} filas={filas} ancho={aw} alto={ah} />;
        if (v.tipo === 'historico') {
          return <Historico v={v} filas={filasHistorico} mes={mes} hoy={meta?.hoy} cargando={anioFilas.cargando} ancho={aw} alto={ah}
            onMes={(m) => mesesValidos.has(m) && setMes(m)} />;
        }
        return <Grafico v={v} filas={filas} sel={sel} onSel={tocar} ancho={aw} alto={ah} />;
      },
    })),
  ];

  const botones = (
    <div className="flex items-center gap-1.5">
      {meta.puede_registrar && pag.registrar && (
        <button type="button" onClick={() => setDlg('nuevo')} className="pbi-boton" data-testid="pbi-registrar"><Plus className="h-4 w-4" /> Registrar</button>
      )}
      {meta.puede_registrar && (pag.id === 'activacion' || pag.id === 'soporte') && (
        <button type="button" onClick={() => setDlg('lista')} className="pbi-boton" data-testid="pbi-registros"><List className="h-4 w-4" /> Registros</button>
      )}
      {!pag.libre && <button type="button" onClick={restablecer} className="pbi-boton" title="Quitar filtros"><RotateCcw className="h-4 w-4" /> <span className="hidden sm:inline">Restablecer</span></button>}
      <button type="button" onClick={completa ? salir : entrar} className="pbi-boton" data-testid="tablero-pantalla-completa"
        title={completa ? 'Salir de pantalla completa (Esc)' : 'Ver en pantalla completa'}>
        {completa ? <><Minimize2 className="h-4 w-4" /> Salir</> : <><Maximize2 className="h-4 w-4" /> <span className="hidden sm:inline">Pantalla completa</span></>}
      </button>
    </div>
  );

  return (
    <div className={`flex flex-col ${completa ? 'fixed inset-0 z-[49]' : 'rounded-[16px] overflow-hidden border'}`}
      style={{ background: T.barra, fontFamily: T.fuente }} data-testid="tableros-contenedor">
      <style>{`.pbi-boton{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;font-size:13px;font-weight:600;color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:10px}
.pbi-boton:hover{background:rgba(255,255,255,.12)}.pbi-scroll::-webkit-scrollbar{width:8px;height:8px}.pbi-scroll::-webkit-scrollbar-thumb{background:#CBD5E1;border-radius:4px}
.pbi-scroll::-webkit-scrollbar-track{background:transparent}[data-testid=tableros-contenedor] .recharts-wrapper *:focus,[data-testid=tableros-contenedor] .recharts-surface:focus{outline:none}`}</style>
      {/* Barra superior, como la del servicio de Power BI */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 shrink-0" style={{ color: '#FFFFFF', background: `linear-gradient(90deg, ${T.barra}, #24497a)` }}>
        <div className="flex items-center gap-3 min-w-0">
          <p className="truncate text-sm font-semibold"><span style={{ color: '#9fd8f0', fontWeight: 400 }}>Reportes ECCP ›</span> {pag.tab}</p>
          {pag.libre && (
            <select value={mes} onChange={(e) => setMes(e.target.value)} className="h-[30px] px-1.5 outline-none rounded" style={estiloSelect}>
              {meses.map(([y, ms]) => <optgroup key={y} label={String(y)}>{ms.map((m) => <option key={m} value={m}>{`${y} · ${MESES[+m.slice(5) - 1]}`}</option>)}</optgroup>)}
            </select>
          )}
        </div>
        {botones}
      </div>

      {/* Lienzo */}
      <div ref={caja} className={`flex-1 min-h-0 ${completa ? 'overflow-auto' : ''}`} style={{ background: T.lienzo }}>
        {pag.libre ? (
          <div className="bg-background p-4 min-h-[400px]"><TableroNovedades meta={meta} mes={mes} sucursal="" /></div>
        ) : movil ? (
          <div className="p-2 space-y-2 relative" style={{ background: T.lienzo, color: T.texto }} onClick={() => setSel(null)}>
            {piezas.map(pieza)}
            {datos.cargando && <Cargando />}
          </div>
        ) : escala > 0 && (
          <div style={{ width: ANCHO * escala, height: ALTO * escala, margin: '0 auto', position: 'relative' }}>
            <div style={{ width: ANCHO, height: ALTO, transform: `scale(${escala})`, transformOrigin: 'top left', position: 'absolute', background: T.lienzo, color: T.texto }}
              onClick={() => setSel(null)} data-testid="pbi-lienzo">
              {piezas.map(pieza)}
              {datos.cargando && <Cargando />}
              {datos.error && <p className="absolute inset-0 grid place-items-center" style={{ color: T.texto2 }}>No se pudo cargar el reporte.</p>}
            </div>
          </div>
        )}
      </div>

      {/* Pestañas de páginas, abajo como en Power BI */}
      <div className="flex overflow-x-auto pbi-scroll shrink-0 px-2" style={{ background: T.barra }}>
        {PAGINAS.map((p) => (
          <button key={p.id} type="button" onClick={() => setPagId(p.id)} data-testid={`tablero-${p.id}`}
            className="px-4 py-2.5 text-[14px] whitespace-nowrap transition-colors font-semibold hover:text-white"
            style={pagId === p.id
              ? { background: T.lienzo, color: T.texto, borderTop: `3px solid ${T.colores[3]}` }
              : { color: 'rgba(255,255,255,0.72)', borderTop: '3px solid transparent' }}>
            {p.tab}
          </button>
        ))}
      </div>

      {pag.registrar === 'decomiso' && eccpMeta && (
        <DecomisoDialog open={dlg === 'nuevo'} onOpenChange={(v) => !v && setDlg(null)} meta={meta} em={eccpMeta} onGuardado={() => setVersion((n) => n + 1)} />
      )}
      {(pag.registrar === 'activacion' || pag.registrar === 'soporte') && (
        <>
          <RegistroSimpleDialog clase={pag.registrar} open={dlg === 'nuevo'} registro={null} meta={meta} eccpMeta={eccpMeta}
            onOpenChange={(v) => !v && setDlg(null)} onGuardado={() => setVersion((n) => n + 1)} />
          <RegistrosDialog clase={pag.registrar} open={dlg === 'lista'} onOpenChange={(v) => !v && setDlg(null)} meta={meta}
            eccpMeta={eccpMeta} mes={mes} onCambio={() => setVersion((n) => n + 1)} />
        </>
      )}
    </div>
  );
}

function Cargando() {
  return <div className="absolute inset-0 grid place-items-center pointer-events-none" style={{ background: 'rgba(238,242,247,0.55)' }}><Loader2 className="h-8 w-8 animate-spin" style={{ color: T.colores[0] }} /></div>;
}
