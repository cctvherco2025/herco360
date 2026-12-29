import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, Search, X, CalendarDays, Clock } from 'lucide-react';
import api from '@/lib/api';
import { abrirPersona } from '@/lib/persona';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

// Búsqueda a pantalla completa del teléfono (se abre con la lupa del encabezado).
// Mismo buscador que la barra de computadora (/search: actividades y usuarios),
// con las últimas búsquedas guardadas en este teléfono.
const CLAVE = 'herco_busquedas';
const leerRecientes = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || []; } catch { return []; } };

export default function BuscarPantalla({ onCerrar }) {
  const navigate = useNavigate();
  const input = useRef(null);
  const [q, setQ] = useState('');
  const [res, setRes] = useState({ activities: [], users: [] });
  const [buscando, setBuscando] = useState(false);
  const [recientes, setRecientes] = useState(leerRecientes);

  useEffect(() => { input.current?.focus(); }, []);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onCerrar]);
  useEffect(() => {
    const t = q.trim();
    if (!t) { setRes({ activities: [], users: [] }); return undefined; }
    setBuscando(true);
    const id = setTimeout(async () => {
      try { const { data } = await api.get(`/search?q=${encodeURIComponent(t)}`); setRes(data); } catch (e) { /* sin conexión: se queda lo anterior */ }
      setBuscando(false);
    }, 250);
    return () => clearTimeout(id);
  }, [q]);

  const guardar = (t) => {
    const lista = [t, ...recientes.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8);
    setRecientes(lista);
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  };
  const quitar = (t) => {
    const lista = recientes.filter((x) => x !== t);
    setRecientes(lista);
    localStorage.setItem(CLAVE, JSON.stringify(lista));
  };
  const ir = (to) => { if (q.trim()) guardar(q.trim()); onCerrar(); navigate(to); };

  const hay = res.activities.length > 0 || res.users.length > 0;
  const titulo = 'px-1 pb-1.5 pt-3 text-[12px] font-semibold uppercase tracking-wide text-muted-foreground';
  const fila = 'flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left active:bg-muted';

  // portal al <body>: el encabezado tiene desenfoque y encerraría un fixed dentro de él
  return createPortal(
    <motion.div role="dialog" aria-label="Buscar" data-testid="buscar-pantalla"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
      className="lg:hidden fixed inset-0 z-[60] flex flex-col bg-background">
      <div className="flex items-center gap-2 border-b px-3 pb-2.5 pt-[calc(env(safe-area-inset-top,0px)+12px)]">
        <button type="button" onClick={onCerrar} aria-label="Volver" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-foreground active:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-muted px-4">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" data-testid="buscar-pantalla-input"
            onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) guardar(q.trim()); }}
            placeholder="Buscar en HERCO OPS" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground" />
          {q && <button type="button" onClick={() => { setQ(''); input.current?.focus(); }} aria-label="Borrar"><X className="h-4 w-4 text-muted-foreground" /></button>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-6">
        {!q.trim() && (
          recientes.length > 0 ? (
            <>
              <p className={titulo}>Recientes</p>
              {recientes.map((t) => (
                <div key={t} className="flex items-center">
                  <button type="button" onClick={() => setQ(t)} className={`${fila} flex-1`}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-muted"><Clock className="h-4 w-4 text-muted-foreground" /></span>
                    <span className="truncate text-[15px] text-foreground">{t}</span>
                  </button>
                  <button type="button" onClick={() => quitar(t)} aria-label={`Quitar ${t}`} className="grid h-9 w-9 place-items-center text-muted-foreground"><X className="h-4 w-4" /></button>
                </div>
              ))}
            </>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">Busca actividades o personas</p>
          )
        )}

        {q.trim() && !hay && !buscando && <p className="py-12 text-center text-sm text-muted-foreground">Sin resultados para «{q.trim()}»</p>}

        {res.activities.length > 0 && (
          <>
            <p className={titulo}>Actividades</p>
            {res.activities.map((a) => (
              <button key={a.id} type="button" onClick={() => ir('/agenda')} className={fila}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[rgba(0,165,223,0.12)]"><CalendarDays className="h-4 w-4 text-[#00a5df]" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-foreground">{a.title}</span>
                  <span className="block text-xs text-muted-foreground">{a.date}{a.start_time ? ` · ${a.start_time}` : ''}</span>
                </span>
              </button>
            ))}
          </>
        )}

        {res.users.length > 0 && (
          <>
            <p className={titulo}>Personas</p>
            {res.users.map((u) => (
              <button key={u.id} type="button" onClick={(e) => { if (q.trim()) guardar(q.trim()); abrirPersona(u, { desde: e.currentTarget.firstElementChild }); onCerrar(); }} className={fila}>
                <Avatar className="h-9 w-9 border"><AvatarImage src={u.avatar_url} /><AvatarFallback>{u.name?.[0]}</AvatarFallback></Avatar>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] text-foreground">{u.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{u.position || 'Usuario'}</span>
                </span>
              </button>
            ))}
          </>
        )}
      </div>
    </motion.div>,
    document.body,
  );
}
