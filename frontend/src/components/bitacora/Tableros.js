import React from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, LabelList, Cell,
} from 'recharts';
import { MESES_CORTO } from './comunes';
import PowerBI from './PowerBI';

// Los tableros ECCP tienen el aspecto del Power BI del departamento (PowerBI.js).
// Aquí quedan las piezas sencillas que usan otras pantallas.
export default function Tableros({ meta }) {
  return <PowerBI meta={meta} />;
}

// Barras de verde (más) a rojo (menos), como en el mockup.
const ESCALA = ['#16a34a', '#65a30d', '#ca8a04', '#ea580c', '#dc2626'];
export const colorRango = (v, max) => ESCALA[Math.min(ESCALA.length - 1, Math.floor((1 - v / (max || 1)) * ESCALA.length))];
const AZUL = '#1e395e';

export function Tarjeta({ titulo, children, className = '' }) {
  return (
    <div className={`rounded-[16px] bg-card border shadow-card p-4 ${className}`}>
      {titulo && <p className="text-xs font-bold tracking-wide uppercase text-muted-foreground mb-3">{titulo}</p>}
      {children}
    </div>
  );
}

export function Indicador({ valor, label, sub, color = AZUL }) {
  return (
    <Tarjeta className="flex flex-col items-center justify-center text-center min-h-[120px]">
      <p className="font-heading text-4xl font-semibold leading-none" style={{ color }}>{valor}</p>
      <p className="text-sm text-muted-foreground mt-2">{label}</p>
      {sub && <p className="text-xs mt-1">{sub}</p>}
    </Tarjeta>
  );
}

export function BarrasH({ datos, alto }) {
  const max = Math.max(...datos.map((d) => d.n), 1);
  if (!datos.length) return <p className="text-sm text-muted-foreground py-8 text-center">Sin datos</p>;
  return (
    <ResponsiveContainer width="100%" height={alto || Math.max(120, datos.length * 30 + 20)}>
      <BarChart data={datos} layout="vertical" margin={{ left: 8, right: 36, top: 4, bottom: 4 }}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="nombre" width={130} tick={{ fontSize: 12 }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} formatter={(v) => [v, 'Cantidad']} />
        <Bar dataKey="n" radius={[0, 4, 4, 0]} barSize={16}>
          {datos.map((d) => <Cell key={d.nombre} fill={colorRango(d.n, max)} />)}
          <LabelList dataKey="n" position="right" style={{ fontSize: 12, fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Columnas({ datos }) {
  const max = Math.max(...datos.map((d) => d.n), 1);
  if (!datos.length) return <p className="text-sm text-muted-foreground py-8 text-center">Sin datos</p>;
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={datos} margin={{ top: 18, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.4} />
        <XAxis dataKey="nombre" tick={{ fontSize: 11 }} interval={0} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} formatter={(v) => [v, 'Cantidad']} />
        <Bar dataKey="n" radius={[4, 4, 0, 0]} maxBarSize={48}>
          {datos.map((d) => <Cell key={d.nombre} fill={colorRango(d.n, max)} />)}
          <LabelList dataKey="n" position="top" style={{ fontSize: 12, fontWeight: 600 }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Historico({ datos, mes }) {
  const filas = datos.map((d) => ({ ...d, label: MESES_CORTO[+d.mes.slice(5) - 1] })).filter((d) => d.mes <= mes);
  return (
    <ResponsiveContainer width="100%" height={200}>
      <AreaChart data={filas} margin={{ top: 18, right: 12, left: -18, bottom: 0 }}>
        <defs><linearGradient id="bitHist" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#00a5df" stopOpacity={0.45} /><stop offset="100%" stopColor="#00a5df" stopOpacity={0.08} /></linearGradient></defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.4} />
        <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip formatter={(v) => [v, 'Registros']} />
        <Area type="linear" dataKey="n" stroke="#00a5df" strokeWidth={2} fill="url(#bitHist)" dot={{ r: 3, fill: '#00a5df' }}>
          <LabelList dataKey="n" position="top" style={{ fontSize: 11 }} />
        </Area>
      </AreaChart>
    </ResponsiveContainer>
  );
}
