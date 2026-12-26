import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Ticket, ArrowLeft } from 'lucide-react';
import api from '@/lib/api';
import { timeAgoEs } from '@/lib/time';
import { PlazoChip } from '@/lib/promoPlazos';
import { useAuth } from '@/context/AuthContext';
import { canAccessFormulariosPrincipal } from '@/lib/constants';

export const ESTADO_TICKET = {
  abierto: { label: 'Abierto', cls: 'bg-[rgba(220,38,38,0.1)] text-[#dc2626]' },
  corregido: { label: 'Corregido', cls: 'bg-[rgba(0,165,223,0.12)] text-[#1e395e] dark:text-[#3cbef6]' },
  cerrado: { label: 'Cerrado', cls: 'bg-[rgba(22,163,74,0.14)] text-[#16a34a]' },
  cancelado: { label: 'Cancelado', cls: 'bg-muted text-muted-foreground' },
};

export function EstadoTicket({ estado }) {
  const e = ESTADO_TICKET[estado] || ESTADO_TICKET.abierto;
  return <span className={`text-xs font-semibold rounded-full px-2 py-0.5 whitespace-nowrap ${e.cls}`}>{e.label}</span>;
}

// "Por atender": lo que espera algo de la persona (corregir si lo tiene
// asignado; validar si revisa en esa tienda).
const porAtender = (t) => (t.soy_asignado ? t.estado === 'abierto' : t.estado === 'corregido');
const FILTROS = [
  { key: 'atender', label: 'Por atender', fn: porAtender },
  { key: 'abierto', label: 'Abiertos', fn: (t) => t.estado === 'abierto' },
  { key: 'corregido', label: 'Corregidos', fn: (t) => t.estado === 'corregido' },
  { key: 'cerrado', label: 'Cerrados', fn: (t) => t.estado === 'cerrado' || t.estado === 'cancelado' },
  { key: 'todos', label: 'Todos', fn: () => true },
];

/* Formulario → Tickets: inconsistencias de Promociones del mes. El coordinador
   ve las que tiene asignadas; el jefe y el gerente, las de su tienda. */
export default function Tickets() {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Seguimientos es parte de Formularios: se regresa ahí (o a Inicio si no tiene esa pantalla)
  const volver = canAccessFormulariosPrincipal(user) ? { to: '/formularios', label: 'Formularios' } : { to: '/', label: 'Inicio' };
  const [tickets, setTickets] = useState(null);
  const [filtro, setFiltro] = useState('atender');

  const load = useCallback(async () => {
    try { const { data } = await api.get('/tickets'); setTickets(data); }
    catch (e) { toast.error('No se pudieron cargar los seguimientos'); setTickets([]); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const f = FILTROS.find((x) => x.key === filtro);
  const lista = (tickets || []).filter(f.fn);

  return (
    <div className="max-w-[900px] mx-auto pt-2">
      <Link to={volver.to} data-testid="tickets-volver"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-3 min-h-[44px] sm:min-h-0">
        <ArrowLeft className="h-3.5 w-3.5" /> {volver.label}
      </Link>
      <div className="mb-5">
        <h1 className="font-heading text-2xl sm:text-3xl font-semibold flex items-center gap-2">
          <Ticket className="h-7 w-7 text-[#00a5df]" /> Seguimientos
        </h1>
        <p className="text-muted-foreground text-sm mt-0.5">Lo que hay que corregir de Promociones del mes y de los formularios: quien lo tiene asignado lo corrige y quien revisa lo valida.</p>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-4" role="tablist">
        {FILTROS.map((x) => {
          const n = (tickets || []).filter(x.fn).length;
          return (
            <button key={x.key} type="button" role="tab" aria-selected={filtro === x.key} onClick={() => setFiltro(x.key)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium border transition-colors ${filtro === x.key ? 'bg-[#1e395e] text-white border-transparent' : 'bg-card text-muted-foreground hover:text-foreground'}`}
              data-testid={`tickets-filtro-${x.key}`}>
              {x.label}{tickets ? ` · ${n}` : ''}
            </button>
          );
        })}
      </div>

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}
        className="rounded-[18px] bg-card border shadow-card overflow-hidden">
        {tickets === null && <p className="text-sm text-muted-foreground text-center py-12">Cargando…</p>}
        {tickets && lista.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-12">
            {filtro === 'atender' ? 'No tienes seguimientos por atender.' : 'Sin seguimientos en este filtro.'}
          </p>
        )}
        {lista.map((t) => {
          const total = (t.lineas || []).length;
          const hechas = (t.lineas || []).filter((l) => l.corregida).length;
          return (
            <button key={t.id} type="button" onClick={() => navigate(`/formularios/tickets/${t.id}`)}
              className="w-full text-left flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-4 border-b last:border-0 hover:bg-muted/40 transition-colors"
              data-testid="ticket-row">
              <span className="order-1 flex-1 sm:flex-none font-mono text-xs text-muted-foreground sm:w-[88px] shrink-0">{t.numero}</span>
              <span className="order-3 basis-full sm:order-2 sm:basis-0 sm:flex-1 sm:min-w-[180px]">
                <span className="block text-sm font-medium">{t.titulo}</span>
                <span className="block text-xs text-muted-foreground">
                  {t.origen?.periodo_label ? `Promociones de ${t.origen.periodo_label} · ` : ''}
                  {t.origen?.tipo === 'formulario' ? 'Formulario · ' : ''}
                  {t.soy_asignado ? 'Asignado a ti' : `Asignado a ${t.asignado_a?.name || '—'}`}
                  {t.reaperturas ? ` · reabierto ${t.reaperturas} vez${t.reaperturas === 1 ? '' : 'es'}` : ''}
                </span>
              </span>
              <span className="order-4 sm:order-3 text-xs text-muted-foreground">{hechas}/{total} corregidas</span>
              {(t.estado === 'abierto' || t.estado === 'corregido') && t.vence && <span className="order-5 sm:order-4"><PlazoChip vence={t.vence} /></span>}
              <span className="order-2 sm:order-5"><EstadoTicket estado={t.estado} /></span>
              <span className="order-6 ml-auto text-xs text-muted-foreground sm:w-[90px] text-right">{timeAgoEs(t.updated_at)}</span>
            </button>
          );
        })}
      </motion.div>
    </div>
  );
}
