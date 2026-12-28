import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  NotebookPen, Download, Plus, Loader2, ChevronRight, Paperclip, FileText, X, Camera, Pencil, Trash2, ImageOff,
} from 'lucide-react';
import api from '@/lib/api';
import { compressImage } from '@/lib/flosPhoto';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/recorridos/RecorridoWizard';
import { confirmar } from '@/components/ConfirmDialog';
import { EstadoTarea } from '@/components/mantenimiento/comunes';
import { CodigoChip } from '@/components/activos/comunes';
import { MES_CORTO } from '@/components/activos/programado';

/* Bitácora del equipo: los trabajos de mantenimiento que se le hicieron.
   Junta lo anotado a mano (de antes de usar la app, reparaciones, lo que no
   estaba programado) con los checklists hechos. Preventivo o correctivo sale
   de una pregunta: ¿el equipo estaba fallando? */

const MAX_ARCHIVOS = 6;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function hoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const fechaLarga = (f) => (f ? `${Number(f.slice(8, 10))} de ${MESES[Number(f.slice(5, 7)) - 1]} de ${f.slice(0, 4)}` : '');
export const lempiras = (n) => `L ${Number(n).toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const quienHizo = (e) => (e.quien === 'proveedor' ? e.proveedor : e.persona_name);

function TipoChip({ tipo }) {
  return tipo === 'correctivo'
    ? <span className="rounded-full bg-[rgba(220,38,38,0.1)] px-2 py-px text-xs font-semibold text-[#b91c1c] dark:text-[#f87171]">Correctivo</span>
    : <span className="rounded-full bg-[rgba(0,165,223,0.14)] px-2 py-px text-xs font-semibold text-[#1e395e] dark:text-[#3cbef6]">Preventivo</span>;
}

function DiaTile({ f }) {
  return (
    <span className="flex h-11 w-11 flex-col items-center justify-center rounded-xl bg-muted leading-none text-[#1e395e] dark:text-[#3cbef6]">
      <span className="font-heading text-[17px] font-semibold">{Number(f.slice(8, 10)) || '—'}</span>
      <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide">{MES_CORTO[Number(f.slice(5, 7)) - 1] || ''}</span>
    </span>
  );
}

const Pastillas = ({ opciones, valor, onChange, label }) => (
  <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={label}>
    {opciones.map(([v, l]) => (
      <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => onChange(v)}
        className={`min-h-10 rounded-[10px] border px-1 text-[13.5px] font-medium transition-colors ${valor === v ? 'border-transparent bg-[#1e395e] text-white' : 'bg-card text-muted-foreground hover:text-foreground'}`}
        data-testid={`bit-${label === 'Quién lo hizo' ? 'quien' : 'falla'}-${v}`}>{l}</button>
    ))}
  </div>
);

// Miniatura de un archivo ya guardado (foto o PDF); al tocarlo se abre.
// Solo fotos normales y PDF se abren en el navegador; otro tipo (un SVG puede
// llevar código) se abre como archivo sin mostrar, para que no corra nada.
const TIPOS_EN_LINEA = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
function ArchivoGuardado({ url, archivo, onQuitar }) {
  const [src, setSrc] = useState(null);
  const esFoto = archivo.content_type?.startsWith('image/');
  useEffect(() => {
    if (!esFoto) return undefined;
    let vivo = true; let obj;
    api.get(url, { responseType: 'blob', silencio: true }).then((r) => { if (vivo) { obj = URL.createObjectURL(r.data); setSrc(obj); } }).catch(() => { if (vivo) setSrc('error'); });
    return () => { vivo = false; if (obj) URL.revokeObjectURL(obj); };
  }, [url, esFoto]);
  const abrir = async () => {
    const w = window.open('', '_blank');
    try {
      const r = await api.get(url, { responseType: 'blob' });
      const obj = URL.createObjectURL(new Blob([r.data], { type: TIPOS_EN_LINEA.includes(archivo.content_type) ? archivo.content_type : 'application/octet-stream' }));
      if (w) w.location.href = obj; else window.location.href = obj;
    } catch { if (w) w.close(); toast.error('No se pudo abrir el archivo'); }
  };
  return (
    <span className="relative">
      <button type="button" onClick={abrir} title={archivo.nombre}
        className="grid h-20 w-20 place-items-center overflow-hidden rounded-xl border bg-muted text-muted-foreground hover:opacity-90">
        {esFoto ? (src === 'error' ? <ImageOff className="h-6 w-6 opacity-60" /> : src ? <img src={src} alt={archivo.nombre} className="h-full w-full object-cover" /> : <span className="h-full w-full animate-pulse" />)
          : <span className="flex flex-col items-center gap-1 px-1 text-[10.5px]"><FileText className="h-6 w-6" /><span className="max-w-[70px] truncate">{archivo.nombre}</span></span>}
      </button>
      {onQuitar && (
        <button type="button" onClick={onQuitar} aria-label={`Quitar ${archivo.nombre}`}
          className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#1e395e] text-white shadow"><X className="h-3.5 w-3.5" /></button>
      )}
    </span>
  );
}

function ArchivoNuevo({ n, onQuitar }) {
  return (
    <span className="relative">
      <span className="grid h-20 w-20 place-items-center overflow-hidden rounded-xl border bg-muted text-muted-foreground">
        {n.preview ? <img src={n.preview} alt={n.nombre} className="h-full w-full object-cover" />
          : <span className="flex flex-col items-center gap-1 px-1 text-[10.5px]"><FileText className="h-6 w-6" /><span className="max-w-[70px] truncate">{n.nombre}</span></span>}
      </span>
      <button type="button" onClick={onQuitar} aria-label={`Quitar ${n.nombre}`}
        className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#1e395e] text-white shadow"><X className="h-3.5 w-3.5" /></button>
    </span>
  );
}

// Anotar (o corregir) un trabajo hecho.
export function AnotarMantenimiento({ open, onOpenChange, activo, personas, entrada, yoId, onSaved }) {
  const [g, setG] = useState(null);
  const [nuevos, setNuevos] = useState([]);
  const [quitar, setQuitar] = useState([]);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    const e = entrada;
    setG(e ? {
      fecha: e.fecha, falla: e.tipo === 'correctivo' ? 'si' : 'no', titulo: e.titulo, trabajo: e.trabajo, repuestos: e.repuestos || '',
      quien: e.quien, persona_id: e.persona_id || '', proveedor: e.proveedor || '', costo: e.costo ?? '',
    } : {
      fecha: hoyISO(), falla: '', titulo: '', trabajo: '', repuestos: '', quien: 'herco',
      persona_id: personas.some((p) => p.id === yoId) ? yoId : '', proveedor: '', costo: '',
    });
    setNuevos([]); setQuitar([]);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => nuevos.forEach((n) => n.preview && URL.revokeObjectURL(n.preview)), [nuevos]);
  if (!g) return null;
  const set = (k, v) => setG((x) => ({ ...x, [k]: v }));
  const guardados = (entrada?.archivos || []).filter((a) => !quitar.includes(a.id));
  const total = guardados.length + nuevos.length;

  const agregar = async (ev) => {
    const files = Array.from(ev.target.files || []);
    ev.target.value = '';
    const libres = MAX_ARCHIVOS - total;
    if (files.length > libres) toast.error(`Máximo ${MAX_ARCHIVOS} archivos`);
    const out = [];
    for (const f of files.slice(0, Math.max(0, libres))) {
      if (f.type === 'application/pdf') out.push({ blob: f, nombre: f.name, preview: null });
      else if (f.type.startsWith('image/')) {
        try { const { blob } = await compressImage(f); out.push({ blob, nombre: f.name.replace(/\.\w+$/, '') + '.jpg', preview: URL.createObjectURL(blob) }); }
        catch { toast.error(`No se pudo leer ${f.name}`); }
      } else toast.error(`${f.name}: solo fotos o PDF`);
    }
    setNuevos((x) => [...x, ...out]);
  };

  const guardar = async () => {
    if (!g.falla) { toast.error('Indica si el equipo estaba fallando'); return; }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('data', JSON.stringify({
        fecha: g.fecha, tipo: g.falla === 'si' ? 'correctivo' : 'preventivo', titulo: g.titulo, trabajo: g.trabajo, repuestos: g.repuestos,
        quien: g.quien, persona_id: g.persona_id, proveedor: g.proveedor, costo: g.quien === 'proveedor' ? g.costo : '', quitar_archivos: quitar,
      }));
      nuevos.forEach((n) => fd.append('archivos', n.blob, n.nombre));
      if (entrada) await api.put(`/activos/${activo.id}/bitacora/${entrada.id}`, fd);
      else await api.post(`/activos/${activo.id}/bitacora`, fd);
      toast.success(entrada ? 'Cambios guardados' : 'Guardado en la bitácora');
      onOpenChange(false);
      onSaved?.();
    } catch (e) { toast.error(e?.response?.data?.detail || 'No se pudo guardar'); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[min(600px,100%)] max-w-none max-h-[92vh] overflow-y-auto rounded-[22px]" data-testid="anotar-dialog">
        <DialogHeader className="text-left">
          <DialogTitle className="font-heading text-xl">{entrada ? 'Corregir trabajo' : 'Anotar mantenimiento'}</DialogTitle>
          <DialogDescription>Para uno que ya se hizo: de antes de usar la app, una reparación o algo que no estaba programado.</DialogDescription>
        </DialogHeader>
        <p className="flex flex-wrap items-center gap-2 text-sm"><CodigoChip codigo={activo.codigo} /> <span className="font-medium">{activo.nombre}</span> <span className="text-muted-foreground">· {activo.sucursal}</span></p>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bit-fecha">Cuándo se hizo</Label>
            <Input id="bit-fecha" type="date" max={hoyISO()} value={g.fecha} onChange={(e) => set('fecha', e.target.value)} className="h-11 sm:max-w-[220px]" data-testid="bit-fecha" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">¿El equipo estaba fallando?</p>
            <Pastillas label="¿El equipo estaba fallando?" opciones={[['si', 'Sí'], ['no', 'No']]} valor={g.falla} onChange={(v) => set('falla', v)} />
            {g.falla && (
              <p className="text-xs text-muted-foreground">Queda como {g.falla === 'si'
                ? <><b className="text-foreground">correctivo</b>: se reparó algo que falló.</>
                : <><b className="text-foreground">preventivo</b>: se hizo para que no falle.</>}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bit-titulo">Título</Label>
            <Input id="bit-titulo" value={g.titulo} maxLength={120} onChange={(e) => set('titulo', e.target.value)} placeholder="Ej. Cambio de disco duro" className="h-11" data-testid="bit-titulo" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bit-trabajo">Trabajo realizado</Label>
            <Textarea id="bit-trabajo" rows={4} maxLength={2000} value={g.trabajo} onChange={(e) => set('trabajo', e.target.value)}
              placeholder="Ej. No grababa. Se cambió el disco por uno de 4 TB y se configuró la grabación." data-testid="bit-trabajo" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bit-repuestos">Repuestos o materiales <span className="font-normal text-muted-foreground">(opcional)</span></Label>
            <Input id="bit-repuestos" value={g.repuestos} maxLength={300} onChange={(e) => set('repuestos', e.target.value)} placeholder="Ej. Disco duro 4 TB" className="h-11" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Quién lo hizo</p>
            <Pastillas label="Quién lo hizo" opciones={[['herco', 'Alguien de Herco'], ['proveedor', 'Un proveedor']]} valor={g.quien} onChange={(v) => set('quien', v)} />
          </div>
          {g.quien === 'proveedor' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px]">
              <div className="space-y-1.5">
                <Label htmlFor="bit-proveedor">Proveedor</Label>
                <Input id="bit-proveedor" value={g.proveedor} maxLength={120} onChange={(e) => set('proveedor', e.target.value)} placeholder="Ej. Seguridad Total" className="h-11" data-testid="bit-proveedor" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="bit-costo">Costo <span className="font-normal text-muted-foreground">(opcional)</span></Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">L</span>
                  <Input id="bit-costo" type="number" inputMode="decimal" min="0" step="0.01" value={g.costo} onChange={(e) => set('costo', e.target.value)} placeholder="0.00" className="h-11 pl-7" data-testid="bit-costo" />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="bit-persona">Persona</Label>
              <NativeSelect id="bit-persona" value={g.persona_id} onChange={(v) => set('persona_id', v)} data-testid="bit-persona">
                <option value="">Elige…</option>
                {personas.map((p) => <option key={p.id} value={p.id}>{p.id === yoId ? `${p.name} (tú)` : p.name}</option>)}
              </NativeSelect>
            </div>
          )}
          <div className="space-y-2">
            <p className="text-sm font-medium">Fotos o factura <span className="font-normal text-muted-foreground">(opcional)</span></p>
            {total > 0 && (
              <div className="flex flex-wrap gap-2.5">
                {guardados.map((a) => (
                  <ArchivoGuardado key={a.id} archivo={a} url={`/activos/${activo.id}/bitacora/${entrada.id}/archivo/${a.id}`} onQuitar={() => setQuitar((x) => [...x, a.id])} />
                ))}
                {nuevos.map((n, i) => <ArchivoNuevo key={i} n={n} onQuitar={() => setNuevos((x) => x.filter((_, j) => j !== i))} />)}
              </div>
            )}
            {total < MAX_ARCHIVOS && (
              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border bg-card px-3.5 text-sm font-medium hover:bg-muted/50">
                <Camera className="h-4 w-4 text-[#00a5df]" /> Agregar foto o PDF
                <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" multiple className="sr-only" onChange={agregar} data-testid="bit-archivos" />
              </label>
            )}
          </div>
        </div>
        <div className="flex flex-row justify-end gap-2 pt-1">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancelar</Button>
          <Button onClick={guardar} disabled={saving} className="rounded-xl bg-[#1e395e] text-white hover:bg-[#162c49]" data-testid="bit-guardar">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : entrada ? 'Guardar cambios' : 'Guardar en la bitácora'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Lo anotado, completo.
function VerEntrada({ e, activo, onClose, onEditar, onBorrado }) {
  if (!e) return null;
  const borrar = async () => {
    const ok = await confirmar({
      tipo: 'danger', titulo: '¿Borrar este trabajo de la bitácora?', mensaje: `«${e.titulo}», del ${fechaLarga(e.fecha)}.`,
      textoConfirmar: 'Borrar', textoCargando: 'Borrando…', textoExito: 'Borrado de la bitácora',
      accion: () => api.delete(`/activos/${activo.id}/bitacora/${e.id}`),
    });
    if (ok) { onClose(); onBorrado(); }
  };
  const Dato = ({ t, children }) => (
    <div className="min-w-0"><dt className="text-xs text-muted-foreground">{t}</dt><dd className="mt-0.5 break-words text-sm">{children}</dd></div>
  );
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="w-[min(560px,100%)] max-w-none max-h-[92vh] overflow-y-auto rounded-[22px]" data-testid="entrada-dialog">
        <DialogHeader className="text-left">
          <div className="flex items-center gap-2"><TipoChip tipo={e.tipo} /><span className="text-xs text-muted-foreground">{fechaLarga(e.fecha)}</span></div>
          <DialogTitle className="font-heading text-xl break-words">{e.titulo}</DialogTitle>
          <DialogDescription className="sr-only">Trabajo de mantenimiento de {activo.codigo}</DialogDescription>
        </DialogHeader>
        <p className="whitespace-pre-line text-sm">{e.trabajo}</p>
        <dl className="grid grid-cols-2 gap-3 border-t pt-3">
          <Dato t="Quién lo hizo">{quienHizo(e)}{e.quien === 'proveedor' ? ' · proveedor' : ''}</Dato>
          {e.quien === 'proveedor' && <Dato t="Costo">{e.costo != null ? lempiras(e.costo) : '—'}</Dato>}
          {e.repuestos && <Dato t="Repuestos o materiales">{e.repuestos}</Dato>}
        </dl>
        {e.archivos?.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {e.archivos.map((a) => <ArchivoGuardado key={a.id} archivo={a} url={`/activos/${activo.id}/bitacora/${e.id}/archivo/${a.id}`} />)}
          </div>
        )}
        <p className="text-xs text-muted-foreground">Anotado por {e.created_by_name}{e.updated_by_name ? ` · corregido por ${e.updated_by_name}` : ''}</p>
        {e.puede_cambiar && (
          <div className="flex flex-row justify-end gap-2">
            <Button variant="outline" onClick={borrar} className="rounded-xl text-[#dc2626] hover:text-[#dc2626]" data-testid="entrada-borrar"><Trash2 className="mr-1.5 h-4 w-4" /> Borrar</Button>
            <Button variant="outline" onClick={onEditar} className="rounded-xl" data-testid="entrada-editar"><Pencil className="mr-1.5 h-4 w-4" /> Corregir</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const FILTROS = [['todo', 'Todo'], ['preventivo', 'Preventivos'], ['correctivo', 'Correctivos']];

// Tarjeta del detalle del equipo.
export default function BitacoraCard({ activo, m, yoId }) {
  const navigate = useNavigate();
  const [bit, setBit] = useState(null);
  const [filtro, setFiltro] = useState('todo');
  const [anotar, setAnotar] = useState(null); // {entrada?}
  const [ver, setVer] = useState(null);
  const [bajando, setBajando] = useState(false);
  const load = useCallback(() => {
    api.get(`/activos/${activo.id}/bitacora`).then(({ data }) => setBit(data)).catch(() => setBit({ entradas: [], puede_anotar: false, personas: [] }));
  }, [activo.id]);
  useEffect(() => { load(); }, [load]);
  if (!bit || !m) return null;

  const items = [
    ...bit.entradas.map((e) => ({ k: `e-${e.id}`, f: e.fecha, tipo: e.tipo, e })),
    ...(m.ultimas || []).map((t) => ({ k: `t-${t.id}`, f: (t.completada_en || t.fecha || '').slice(0, 10), tipo: 'preventivo', t })),
  ].sort((a, b) => b.f.localeCompare(a.f));
  const cuenta = (k) => (k === 'todo' ? items.length : items.filter((x) => x.tipo === k).length);
  const visibles = items.filter((x) => filtro === 'todo' || x.tipo === filtro);

  const descargar = async () => {
    setBajando(true);
    try {
      const res = await api.get(`/activos/${activo.id}/bitacora-excel`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url; a.download = `Bitacora_${activo.codigo}.xlsx`; document.body.appendChild(a); a.click();
      a.remove(); URL.revokeObjectURL(url);
    } catch { toast.error('No se pudo descargar la bitácora'); }
    finally { setBajando(false); }
  };
  const puede = bit.puede_anotar;

  return (
    <section className="rounded-[18px] border bg-card p-4 shadow-card sm:p-5" data-testid="bitacora">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-heading text-base font-semibold"><NotebookPen className="h-4 w-4 text-[#00a5df]" /> Bitácora</h2>
        <div className="flex items-center gap-1.5">
          {items.length > 0 && (
            <button type="button" onClick={descargar} disabled={bajando} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[12.5px] font-semibold text-[#00a5df] hover:underline disabled:opacity-60" data-testid="bitacora-descargar">
              {bajando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Descargar
            </button>
          )}
          {puede && items.length > 0 && (
            <Button size="sm" onClick={() => setAnotar({})} className="rounded-xl bg-[#1e395e] text-white hover:bg-[#162c49]" data-testid="bitacora-anotar">
              <Plus className="mr-1 h-4 w-4" /> Anotar
            </Button>
          )}
        </div>
      </div>

      {!items.length ? (
        <>
          <p className="text-sm text-muted-foreground">
            {puede ? 'Aún no hay trabajos anotados. Si se le hizo mantenimiento antes, anótalo con la fecha en que se hizo.' : 'Aún no hay trabajos de mantenimiento hechos a este equipo.'}
          </p>
          {puede && (
            <Button variant="outline" onClick={() => setAnotar({})} className="mt-3 rounded-xl" data-testid="bitacora-anotar">
              <NotebookPen className="mr-1.5 h-4 w-4" /> Anotar mantenimiento
            </Button>
          )}
        </>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Filtrar bitácora">
            {FILTROS.map(([k, l]) => (
              <button key={k} type="button" role="tab" aria-selected={filtro === k} onClick={() => setFiltro(k)}
                className={`min-h-8 rounded-full border px-3 text-[13px] font-medium transition-colors ${filtro === k ? 'border-transparent bg-[#1e395e] text-white' : 'bg-card text-muted-foreground hover:text-foreground'}`}
                data-testid={`bitacora-filtro-${k}`}>{l} · {cuenta(k)}</button>
            ))}
          </div>
          {!visibles.length ? (
            <p className="rounded-xl border border-dashed px-4 py-4 text-center text-sm text-muted-foreground">Nada en este filtro.</p>
          ) : (
            <div className="overflow-hidden rounded-xl border">
              {visibles.map(({ k, f, e, t }) => (e ? (
                <button key={k} type="button" onClick={() => setVer(e)} data-testid="bitacora-fila"
                  className="grid w-full grid-cols-[44px_minmax(0,1fr)_16px] items-center gap-3 border-t px-3 py-2.5 text-left first:border-t-0 hover:bg-muted/40">
                  <DiaTile f={f} />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-semibold">{e.titulo}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">{e.trabajo}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <TipoChip tipo={e.tipo} />
                      <span>{f.slice(0, 4)} · {quienHizo(e)}</span>
                      {e.costo != null && <span className="font-medium text-foreground">{lempiras(e.costo)}</span>}
                      {e.archivos?.length > 0 && <span className="inline-flex items-center gap-0.5"><Paperclip className="h-3 w-3" />{e.archivos.length}</span>}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </button>
              ) : (
                <button key={k} type="button" onClick={() => navigate(`/mantenimiento/tareas/${t.id}`)} data-testid="bitacora-fila"
                  className="grid w-full grid-cols-[44px_minmax(0,1fr)_16px] items-center gap-3 border-t px-3 py-2.5 text-left first:border-t-0 hover:bg-muted/40">
                  <DiaTile f={f} />
                  <span className="min-w-0">
                    <span className="block break-words text-sm font-semibold">{t.checklist_nombre}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <TipoChip tipo="preventivo" />
                      <span>{f.slice(0, 4)} · Checklist <span className="font-mono">{t.numero}</span></span>
                      {t.tiene_falla && <span className="font-semibold text-[#dc2626]">{t.fallas || 1} falla{(t.fallas || 1) === 1 ? '' : 's'}</span>}
                      {t.estado === 'incompleta' && <EstadoTarea tarea={t} ahora={m.ahora} />}
                    </span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </button>
              )))}
            </div>
          )}
        </>
      )}

      <AnotarMantenimiento open={!!anotar} onOpenChange={(v) => { if (!v) setAnotar(null); }} activo={activo} personas={bit.personas}
        entrada={anotar?.entrada} yoId={yoId} onSaved={load} />
      <VerEntrada e={ver} activo={activo} onClose={() => setVer(null)} onBorrado={load}
        onEditar={() => { const e = ver; setVer(null); setAnotar({ entrada: e }); }} />
    </section>
  );
}
