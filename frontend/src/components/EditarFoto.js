import React, { useEffect, useRef, useState } from 'react';
import { Camera, Eye, Image as Galeria, Loader2, RotateCw, Trash2, X, ZoomIn, ZoomOut } from 'lucide-react';
import { toast } from 'sonner';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { abrirPersona, tieneFoto, useEditarFoto } from '@/lib/persona';
import useAtrasCierra from '@/lib/useAtrasCierra';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';

const LADO = 720;      // lado de la foto guardada: se ve bien ampliada y pesa poco
const MAX_TRABAJO = 1600; // la original se achica antes de editarla (memoria del teléfono)
const ZOOM_MAX = 4;
const esTactil = () => window.matchMedia?.('(pointer: coarse)').matches;

const aBlob = (canvas, calidad) => new Promise((ok, mal) => {
  canvas.toBlob((b) => { canvas.width = 0; canvas.height = 0; if (b) ok(b); else mal(new Error('No se pudo procesar la foto')); }, 'image/jpeg', calidad);
});
const cargar = (url) => new Promise((ok, mal) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => mal(new Error('No se pudo leer la foto. Prueba con otra (JPG o PNG).'));
  img.src = url;
});

// Copia de trabajo: tamaño razonable, fondo blanco y, si se pide, girada 90°.
async function preparar(origen, girar = false) {
  const url = URL.createObjectURL(origen);
  try {
    const img = await cargar(url);
    const k = Math.min(1, MAX_TRABAJO / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k)); const h = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas');
    c.width = girar ? h : w; c.height = girar ? w : h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    if (girar) { ctx.translate(h, 0); ctx.rotate(Math.PI / 2); }
    ctx.drawImage(img, 0, 0, w, h);
    const medidas = { w: c.width, h: c.height };
    const blob = await aBlob(c, 0.92);
    return { blob, url: URL.createObjectURL(blob), ...medidas };
  } finally { URL.revokeObjectURL(url); }
}

// Mover y acercar la foto dentro del círculo: un dedo mueve, dos acercan; en
// computadora se arrastra y la rueda acerca.
function Recorte({ foto, ocupado, onGirar, onCancelar, onListo }) {
  const marco = useRef(null);
  const [lado, setLado] = useState(0);
  const [v, setV] = useState({ z: 1, x: 0, y: 0 });
  const dedos = useRef(new Map());

  useEffect(() => {
    const medir = () => setLado(marco.current?.clientWidth || 0);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(marco.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { setV({ z: 1, x: 0, y: 0 }); }, [foto]);

  // x, y van en «lados del marco», así no dependen del tamaño de la pantalla
  const menor = Math.min(foto.w, foto.h);
  const limitar = ({ z, x, y }) => {
    const zz = Math.min(ZOOM_MAX, Math.max(1, z));
    const mx = ((foto.w / menor) * zz - 1) / 2; const my = ((foto.h / menor) * zz - 1) / 2;
    return { z: zz, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
  };
  const limitarRef = useRef(limitar); limitarRef.current = limitar;
  // acercar alrededor de un punto (px, py medidos desde el centro del marco)
  const acercar = (factor, px = 0, py = 0) => setV((a) => {
    const z = Math.min(ZOOM_MAX, Math.max(1, a.z * factor)); const f = z / a.z;
    return limitarRef.current({ z, x: px - (px - a.x) * f, y: py - (py - a.y) * f });
  });

  useEffect(() => {
    const el = marco.current;
    const rueda = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      acercar(Math.exp(-e.deltaY / 500), (e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
    };
    el.addEventListener('wheel', rueda, { passive: false });
    return () => el.removeEventListener('wheel', rueda);
  }, []);

  const bajar = (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); };
  const soltar = (e) => dedos.current.delete(e.pointerId);
  const mover = (e) => {
    const antes = dedos.current.get(e.pointerId);
    if (!antes || !lado) return;
    const ahora = { x: e.clientX, y: e.clientY };
    const otro = [...dedos.current].find(([id]) => id !== e.pointerId)?.[1];
    dedos.current.set(e.pointerId, ahora);
    if (otro) {
      const r = marco.current.getBoundingClientRect();
      const d0 = Math.hypot(antes.x - otro.x, antes.y - otro.y) || 1; const d1 = Math.hypot(ahora.x - otro.x, ahora.y - otro.y);
      acercar(d1 / d0, ((ahora.x + otro.x) / 2 - r.left) / r.width - 0.5, ((ahora.y + otro.y) / 2 - r.top) / r.height - 0.5);
    }
    const parte = (otro ? 0.5 : 1) / lado;
    setV((a) => limitarRef.current({ ...a, x: a.x + (ahora.x - antes.x) * parte, y: a.y + (ahora.y - antes.y) * parte }));
  };
  const teclas = (e) => {
    const paso = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] }[e.key];
    if (!paso) return;
    e.preventDefault();
    setV((a) => limitarRef.current({ ...a, x: a.x + paso[0], y: a.y + paso[1] }));
  };

  const listo = async () => {
    const img = await cargar(foto.url);
    const tam = menor / v.z; // lado del recorte, en píxeles de la foto
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, foto.w / 2 - tam / 2 - v.x * tam, foto.h / 2 - tam / 2 - v.y * tam, tam, tam, 0, 0, LADO, LADO);
    return aBlob(c, 0.88);
  };

  const redondo = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/10 disabled:opacity-50';
  return (
    <div className="flex h-full flex-col text-white" data-testid="foto-recorte">
      <div className="flex items-center justify-between px-2 pt-[calc(env(safe-area-inset-top,0px)+8px)] sm:pt-2">
        <button type="button" onClick={onCancelar} disabled={ocupado} aria-label="Cancelar" className={redondo}><X className="h-5 w-5" /></button>
        <DialogTitle className="text-base font-semibold">Mover y ajustar</DialogTitle>
        <button type="button" onClick={onGirar} disabled={ocupado} aria-label="Girar la foto" className={redondo} data-testid="foto-girar"><RotateCw className="h-5 w-5" /></button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center overflow-hidden p-5">
        <div ref={marco} tabIndex={0} role="img" aria-label="Foto en el recorte. Muévela con las flechas."
          onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} onKeyDown={teclas} data-testid="foto-marco"
          className="relative aspect-square w-[min(100%,380px,56dvh)] cursor-grab touch-none select-none outline-none active:cursor-grabbing">
          {lado > 0 && (
            <img src={foto.url} alt="" draggable={false} className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
              style={{
                width: (foto.w / menor) * lado, height: (foto.h / menor) * lado,
                transform: `translate(-50%, -50%) translate(${v.x * lado}px, ${v.y * lado}px) scale(${v.z})`,
              }} />
          )}
          {/* todo lo que queda fuera del círculo se oscurece */}
          <span className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgba(11,20,34,0.72)] ring-2 ring-white/90" />
        </div>
      </div>
      <div className="relative space-y-4 px-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]">
        <div className="mx-auto flex max-w-[380px] items-center gap-3">
          <ZoomOut className="h-4 w-4 shrink-0 text-white/70" />
          <input type="range" min="1" max={ZOOM_MAX} step="0.01" value={v.z} aria-label="Acercar" data-testid="foto-zoom"
            onChange={(e) => acercar(Number(e.target.value) / v.z)} className="h-11 w-full accent-[#3cbef6]" />
          <ZoomIn className="h-4 w-4 shrink-0 text-white/70" />
        </div>
        <button type="button" disabled={ocupado || !lado} onClick={() => onListo(listo)} data-testid="foto-listo"
          className="mx-auto flex h-12 w-full max-w-[380px] items-center justify-center gap-2 rounded-xl bg-white text-[15px] font-semibold text-[#1e395e] active:scale-[0.98] disabled:opacity-70">
          {ocupado && <Loader2 className="h-4 w-4 animate-spin" />}{ocupado ? 'Guardando…' : 'Listo'}
        </button>
      </div>
    </div>
  );
}

export default function EditarFoto() {
  const { user, refreshUser } = useAuth();
  const [pedido, setPedido] = useEditarFoto();
  const [foto, setFoto] = useState(null); // copia de trabajo mientras se recorta
  const [ocupado, setOcupado] = useState('');
  const camara = useRef(null); const galeria = useRef(null);
  const ultimo = useRef(null);
  if (pedido) ultimo.current = pedido;
  const { persona, propia } = ultimo.current || {};
  const conFoto = tieneFoto(persona?.avatar_url);
  const params = propia ? undefined : { usuario: persona?.id };

  const soltarFoto = () => setFoto((f) => { if (f) URL.revokeObjectURL(f.url); return null; });
  const cerrar = () => { if (ocupado === 'subir') return; setPedido(null); soltarFoto(); setOcupado(''); };
  useAtrasCierra(!!pedido, cerrar);

  const elegir = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Elige una foto'); return; }
    setOcupado('leer');
    try { const f = await preparar(file); soltarFoto(); setFoto(f); } catch (err) { toast.error(err.message); }
    setOcupado('');
  };
  const girar = async () => {
    setOcupado('leer');
    try { const f = await preparar(foto.blob, true); soltarFoto(); setFoto(f); } catch (err) { toast.error(err.message); }
    setOcupado('');
  };
  const terminar = async (url, mensaje) => {
    ultimo.current?.onCambio?.(url);
    if (propia || persona?.id === user?.id) await refreshUser();
    toast.success(mensaje);
    setPedido(null); soltarFoto();
  };
  const subir = async (recortar) => {
    setOcupado('subir');
    try {
      const fd = new FormData();
      fd.append('foto', await recortar(), 'perfil.jpg');
      const { data } = await api.post('/avatar', fd, { params });
      await terminar(data.avatar_url, 'Foto de perfil actualizada');
    } catch (err) { toast.error(err?.response?.data?.detail || err.message || 'No se pudo subir la foto'); }
    setOcupado('');
  };
  const quitar = async () => {
    setOcupado('quitar');
    try {
      const { data } = await api.delete('/avatar', { params });
      await terminar(data.avatar_url, 'Foto quitada');
    } catch (err) { toast.error(err?.response?.data?.detail || 'No se pudo quitar la foto'); }
    setOcupado('');
  };

  const Opcion = ({ icon: Icon, texto, onClick, testid, rojo, girando }) => (
    <button type="button" onClick={onClick} disabled={!!ocupado} data-testid={testid}
      className="flex min-w-[76px] flex-col items-center gap-2 rounded-xl p-2 text-[13px] font-medium text-foreground hover:bg-muted disabled:opacity-60">
      <span className={`grid h-14 w-14 place-items-center rounded-full border ${rojo ? 'text-[#dc2626]' : 'text-[#1e395e] dark:text-[#3cbef6]'}`}>
        {girando ? <Loader2 className="h-6 w-6 animate-spin" /> : <Icon className="h-6 w-6" />}
      </span>
      {texto}
    </button>
  );

  return (
    <Dialog open={!!pedido} onOpenChange={(o) => { if (!o) cerrar(); }}>
      <DialogContent aria-describedby={undefined} data-testid="editar-foto" onInteractOutside={(e) => { if (foto) e.preventDefault(); }}
        className={foto
          ? 'z-[70] block h-[100dvh] max-w-none overflow-hidden border-0 bg-[#0b1422] p-0 sm:h-[640px] sm:max-h-[92dvh] sm:max-w-[460px] sm:rounded-[22px] [&>button]:hidden'
          : 'z-[70] bottom-0 top-auto max-w-none translate-y-0 gap-5 rounded-t-[22px] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] sm:bottom-auto sm:top-[50%] sm:max-w-[400px] sm:translate-y-[-50%] sm:rounded-[22px]'}>
        <input ref={camara} type="file" accept="image/*" capture="user" className="hidden" onChange={elegir} data-testid="foto-input-camara" />
        <input ref={galeria} type="file" accept="image/*" className="hidden" onChange={elegir} data-testid="foto-input-galeria" />
        {foto ? <Recorte foto={foto} ocupado={!!ocupado} onGirar={girar} onCancelar={soltarFoto} onListo={subir} /> : (
          <>
            <DialogTitle className="font-heading text-lg">Foto de perfil</DialogTitle>
            {!propia && persona?.name && <DialogDescription className="-mt-4">{persona.name}</DialogDescription>}
            <div className="flex flex-wrap justify-around gap-1">
              {esTactil() && <Opcion icon={Camera} texto="Cámara" onClick={() => camara.current?.click()} testid="foto-camara" />}
              <Opcion icon={Galeria} texto={esTactil() ? 'Galería' : 'Elegir foto'} onClick={() => galeria.current?.click()} testid="foto-galeria" girando={ocupado === 'leer'} />
              {conFoto && <Opcion icon={Eye} texto="Ver" onClick={() => { cerrar(); abrirPersona(persona, { vista: 'completa' }); }} testid="foto-ver" />}
              {conFoto && <Opcion icon={Trash2} texto="Quitar" rojo onClick={quitar} testid="foto-quitar" girando={ocupado === 'quitar'} />}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
