import React, { useEffect, useRef, useState } from 'react';
import * as D from '@radix-ui/react-dialog';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Briefcase, Building2, CalendarPlus, Camera, Mail, Phone, Settings, Store, UserRound, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { abrirEditarFoto, avisarActividad, iniciales, tieneFoto, usePersonaAbierta } from '@/lib/persona';
import { horaSugerida, ymd } from '@/lib/time';
import useAtrasCierra from '@/lib/useAtrasCierra';
import ActivityModal from '@/components/ActivityModal';

function Cara({ p, className = '', texto = 'text-7xl' }) {
  return tieneFoto(p?.avatar_url)
    ? <img src={p.avatar_url} alt={`Foto de ${p.name}`} draggable={false} className={`object-cover ${className}`} />
    : <span role="img" aria-label={`${p?.name || ''}, sin foto`} className={`grid place-items-center bg-[radial-gradient(120%_140%_at_70%_0%,#2a4f7f_0%,#1e395e_55%,#142a47_100%)] font-heading font-semibold text-white ${texto} ${className}`}>{iniciales(p?.name)}</span>;
}

function Dato({ icon: Icon, etiqueta, children }) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <Icon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" />
      <div className="min-w-0"><p className="text-xs text-muted-foreground">{etiqueta}</p><div className="break-words text-[15px] text-foreground">{children}</div></div>
    </div>
  );
}

// Al tocar la foto de alguien: crece desde donde se tocó con «Ver perfil» e
// «Invitar a reunión» (en la propia, «Cambiar foto»). Tocarla otra vez la
// muestra a pantalla completa.
export default function VerPersona() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const quieto = useReducedMotion();
  const [abierta, setAbierta] = usePersonaAbierta();
  const [vista, setVista] = useState('foto'); // foto | completa | perfil
  const [ficha, setFicha] = useState(null); // null: cargando · false: no se pudo ver
  const [invitar, setInvitar] = useState({ open: false });
  const ultima = useRef(null);
  if (abierta) ultima.current = abierta; // se sigue viendo mientras se cierra
  const base = ultima.current?.persona;
  const origen = ultima.current?.origen;
  // la ficha trae la foto de hoy; lo guardado en una actividad puede ser viejo
  const p = ficha && ficha.id === base?.id ? { ...base, ...ficha } : base;
  const soyYo = !!base && base.id === user?.id;
  const cerrar = () => setAbierta(null);
  useAtrasCierra(!!abierta, cerrar);

  useEffect(() => {
    if (!abierta) return undefined;
    let vivo = true;
    setVista(abierta.vista); setFicha(null);
    api.get(`/users/${abierta.persona.id}/ficha`).then(({ data }) => vivo && setFicha(data)).catch(() => vivo && setFicha(false));
    return () => { vivo = false; };
  }, [abierta]);

  const invitarla = () => {
    const hoy = ymd(new Date());
    setInvitar({ open: true, fecha: hoy, hora: horaSugerida(hoy), participantes: [p.id] });
    cerrar();
  };
  const cambiarFoto = () => { cerrar(); abrirEditarFoto({ persona: user, propia: true }); };
  const noInvita = ficha === null ? '' : ficha === false ? 'No disponible' : !ficha.puede_invitar ? 'No usa la Agenda' : '';
  const puedeInvitar = !!ficha && ficha.puede_invitar;

  const accion = 'flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 px-2 py-2.5 text-[13px] font-semibold text-[#1e395e] hover:bg-muted active:bg-muted disabled:opacity-50 dark:text-[#3cbef6]';
  const ancho = Math.min(300, window.innerWidth * 0.8);
  const entrada = quieto || !origen ? { opacity: 0, scale: 0.96 }
    : { opacity: 0.5, x: origen.x - window.innerWidth / 2, y: origen.y - window.innerHeight / 2, scale: origen.ancho / ancho };

  return (
    <>
      <D.Root open={!!abierta} onOpenChange={(o) => { if (!o) cerrar(); }}>
        <D.Portal>
          <D.Overlay className={`fixed inset-0 z-[70] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 ${vista === 'completa' ? 'bg-black' : 'bg-black/60'}`} />
          <D.Content aria-describedby={undefined} data-testid="ver-persona" data-vista={vista}
            onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }}
            className={`fixed inset-0 z-[70] grid outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 ${vista === 'perfil' ? 'items-end justify-items-center sm:items-center' : 'place-items-center'}`}>
            <D.Title className="sr-only">{p?.name || 'Persona'}</D.Title>

            {vista === 'foto' && (
              <motion.div initial={entrada} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} transition={quieto ? { duration: 0.1 } : { type: 'spring', stiffness: 420, damping: 36 }}
                style={{ width: ancho }} className="overflow-hidden rounded-[18px] bg-card shadow-2xl">
                <button type="button" onClick={() => tieneFoto(p?.avatar_url) && setVista('completa')} aria-label={tieneFoto(p?.avatar_url) ? 'Ver la foto completa' : p?.name}
                  className="relative block w-full outline-none" data-testid="persona-foto">
                  <Cara p={p} className="aspect-square w-full" />
                  <span className="absolute inset-x-0 top-0 truncate bg-gradient-to-b from-black/65 to-transparent px-4 pb-8 pt-3 text-left text-[17px] font-semibold text-white">{p?.name}</span>
                </button>
                <div className="flex divide-x">
                  <button type="button" onClick={() => setVista('perfil')} className={accion} data-testid="persona-perfil"><UserRound className="h-5 w-5" />Ver perfil</button>
                  {soyYo
                    ? <button type="button" onClick={cambiarFoto} className={accion} data-testid="persona-cambiar-foto"><Camera className="h-5 w-5" />Cambiar foto</button>
                    : <button type="button" onClick={invitarla} disabled={!puedeInvitar} className={accion} data-testid="persona-invitar"><CalendarPlus className="h-5 w-5" />{noInvita || 'Invitar a reunión'}</button>}
                </div>
              </motion.div>
            )}

            {vista === 'completa' && (
              <motion.div initial={{ opacity: 0.4, scale: quieto ? 1 : 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.18 }}
                onClick={(e) => { if (e.target === e.currentTarget) cerrar(); }} className="grid h-full w-full place-items-center">
                <Cara p={p} className="aspect-square w-[min(100vw,82dvh,720px)]" texto="text-9xl" />
                <div className="absolute inset-x-0 top-0 flex items-center gap-2 px-2 pt-[calc(env(safe-area-inset-top,0px)+8px)] text-white">
                  <button type="button" onClick={cerrar} aria-label="Cerrar" className="grid h-11 w-11 place-items-center rounded-full hover:bg-white/10" data-testid="persona-cerrar"><ArrowLeft className="h-5 w-5" /></button>
                  <span className="truncate text-[17px] font-semibold">{p?.name}</span>
                </div>
              </motion.div>
            )}

            {vista === 'perfil' && (
              <motion.div initial={{ opacity: 0.6, y: quieto ? 0 : 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }} data-testid="persona-ficha"
                className="relative max-h-[90dvh] w-full overflow-y-auto rounded-t-[22px] bg-card px-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] pt-7 shadow-2xl sm:max-w-[400px] sm:rounded-[22px]">
                <button type="button" onClick={cerrar} aria-label="Cerrar" className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="h-5 w-5" /></button>
                <div className="flex flex-col items-center text-center">
                  <button type="button" disabled={!tieneFoto(p?.avatar_url)} onClick={() => setVista('completa')} aria-label="Ver la foto completa" className="rounded-full">
                    <Cara p={p} className="h-32 w-32 rounded-full" texto="text-4xl" />
                  </button>
                  <p className="mt-3 break-words font-heading text-xl font-semibold text-foreground">{p?.name}</p>
                  {p?.position && <p className="text-sm text-muted-foreground">{p.position}</p>}
                </div>
                <div className="mt-5">
                  {soyYo ? (
                    <div className="flex gap-2">
                      <button type="button" onClick={cambiarFoto} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-semibold hover:bg-muted"><Camera className="h-4 w-4" />Cambiar foto</button>
                      <button type="button" onClick={() => { navigate('/configuracion', { replace: true }); cerrar(); }} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1e395e] text-sm font-semibold text-white hover:bg-[#162c49]"><Settings className="h-4 w-4" />Mis datos</button>
                    </div>
                  ) : (
                    <button type="button" onClick={invitarla} disabled={!puedeInvitar} data-testid="ficha-invitar"
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1e395e] text-[15px] font-semibold text-white hover:bg-[#162c49] disabled:opacity-60">
                      <CalendarPlus className="h-4 w-4" />{noInvita || 'Invitar a reunión'}
                    </button>
                  )}
                </div>
                <div className="mt-3 divide-y">
                  {p?.position && <Dato icon={Briefcase} etiqueta="Cargo">{p.position}</Dato>}
                  {(p?.area || p?.departamento) && <Dato icon={Building2} etiqueta="Área">{[p.area, p.departamento].filter(Boolean).join(' · ')}</Dato>}
                  {p?.sucursal && <Dato icon={Store} etiqueta="Tienda">{p.sucursal}</Dato>}
                  {p?.email && <Dato icon={Mail} etiqueta="Correo"><a href={`mailto:${p.email}`} className="text-[#0077a3] hover:underline dark:text-[#3cbef6]">{p.email}</a></Dato>}
                  {p?.phone && <Dato icon={Phone} etiqueta="Teléfono"><a href={`tel:${p.phone}`} className="text-[#0077a3] hover:underline dark:text-[#3cbef6]">{p.phone}</a></Dato>}
                </div>
              </motion.div>
            )}
          </D.Content>
        </D.Portal>
      </D.Root>
      {/* solo se monta al invitar: la ventana de siempre, con la persona ya puesta */}
      {invitar.participantes && (
        <ActivityModal open={invitar.open} onOpenChange={(o) => setInvitar((s) => ({ ...s, open: o }))} activity={null}
          defaultDate={invitar.fecha} defaultTime={invitar.hora} defaultParticipants={invitar.participantes} onSaved={avisarActividad} />
      )}
    </>
  );
}
