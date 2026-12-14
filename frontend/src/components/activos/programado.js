import React from 'react';
import { frecuenciaTexto } from '@/components/mantenimiento/comunes';

// Lo programado de un equipo (GET /mantenimiento/equipos y /mantenimiento/activo/{id}).
export const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// 'YYYY-MM-DD…' → "14 nov"
export function diaMes(s) {
  const [, m, d] = (s || '').slice(0, 10).split('-').map(Number);
  return m && d ? `${d} ${MES_CORTO[m - 1]}` : '—';
}

const diasEntre = (a, b) => Math.round((new Date(b.slice(0, 10)) - new Date(a.slice(0, 10))) / 86400000);

// Nota bajo la fecha: "Venció hace 3 días" o "Reprogramado · era 14 nov".
export function notaProximo(prox, ahora) {
  if (!prox) return '';
  if (prox.vencida) {
    const n = ahora ? diasEntre(prox.vence_en, ahora) : 0;
    return n <= 0 ? 'Vence hoy' : n === 1 ? 'Venció ayer' : `Venció hace ${n} días`;
  }
  if (prox.reprogramada && prox.fecha_original) return `Reprogramado · era ${diaMes(prox.fecha_original)}`;
  return '';
}

export function ProximoChip({ prox, className = '' }) {
  if (!prox) return null;
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${prox.vencida
      ? 'bg-[rgba(220,38,38,0.1)] text-[#dc2626]' : 'bg-[rgba(0,165,223,0.14)] text-[#1e395e] dark:text-[#3cbef6]'} ${className}`}
      data-testid="proximo-chip">
      {diaMes(prox.fecha)}{prox.vencida ? ' · vencido' : ''}
    </span>
  );
}

export const cadaCuanto = (p) => (p ? frecuenciaTexto(p) : '');

// "Avisa a Ana el día que toca y un día antes de vencer. Si se vence o hay una falla, te avisa a ti."
export function avisoTexto(p, yoId) {
  const quien = (p.responsable?.name || '').split(/\s+/).slice(0, 2).join(' ') || 'quien lo hace';
  const cuando = !p.aviso_previo_dias ? 'el día que toca' : p.aviso_previo_dias === 1 ? '1 día antes' : `${p.aviso_previo_dias} días antes`;
  const h = Number(p.recordatorio_horas) || 0;
  const rec = !h ? '' : h % 24 === 0 ? ` y ${h === 24 ? 'un día' : `${h / 24} días`} antes de vencer` : ` y ${h} horas antes de vencer`;
  const sups = (p.supervisores?.length ? p.supervisores : [p.supervisor]).filter(Boolean);
  const nombres = sups.map((s) => (s.id === yoId ? 'ti' : (s.name || '').split(/\s+/).slice(0, 2).join(' ')));
  const lista = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}` : nombres[0] || '';
  const sup = `avisa a ${lista}`;
  return `Avisa a ${quien} ${cuando}${rec}. Si se vence o hay una falla, ${sup}.`;
}
