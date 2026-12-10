import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Wand2, Pencil, UserRound, Users, MessageSquareWarning } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import SelectorHora from '@/components/SelectorHora';
import { Buscador } from '@/components/mantenimiento/comunes';
import { armarDescripcion, Campo, Selector, TIPO_COLOR, ResultadoChip, fechaCorta, nombreSucursal } from './comunes';

const OTRO = '__otro';
const TIPOS_UI = [
  { id: 'cliente', icon: UserRound, sub: 'Cliente que necesita ayuda en piso' },
  { id: 'colaborador', icon: Users, sub: 'Hallazgo operativo en tienda' },
  { id: 'queja', icon: MessageSquareWarning, sub: 'Investigar una calificación' },
];
const PRIMER_RESULTADO = { cliente: 'atendida', colaborador: 'resuelto', queja: 'pendiente' };
const ahoraHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function vacio(meta, base = {}) {
  return {
    tipo: 'cliente', fecha: meta?.hoy || '', hora: ahoraHM(),
    sucursal: meta?.mi_sucursal && meta.sucursales.some((s) => s.id === meta.mi_sucursal) ? meta.mi_sucursal : (meta?.sucursales?.[0]?.id || ''),
    area: '', ubicacion: '', observacion: '', avisado_id: '', avisado_nombre: '', medio: 'radio',
    resultado: 'atendida', atendio_id: '', atendio_nombre: '', hora_llegada: '', llevo: '', descripcion: '', ...base,
  };
}

// Colaborador elegido de la lista de la tienda, u «Otro» escrito a mano (cajeros, encargados sin usuario).
export function ElegirPersona({ gente, id, nombre, onChange, placeholder, testid }) {
  const [otro, setOtro] = useState(false);
  const opciones = useMemo(() => [
    ...gente.map((g) => ({ id: g.id, label: g.nombre, sub: [g.cargo, g.area].filter(Boolean).join(' · ') })),
    { id: OTRO, label: 'Otro (escribir nombre o puesto)…' },
  ], [gente]);
  return (
    <div className="space-y-2">
      <Buscador value={otro ? OTRO : id} placeholder={placeholder} testid={testid} opciones={opciones}
        onLibre={(t) => { setOtro(false); onChange('', t); }} textoLibre={!id && !otro ? nombre : ''}
        onChange={(v) => {
          if (v === OTRO) { setOtro(true); onChange('', ''); return; }
          setOtro(false); onChange(v, gente.find((g) => g.id === v)?.nombre || '');
        }} />
      {otro && <Input autoFocus value={nombre} onChange={(e) => onChange('', e.target.value)} placeholder="Ej. Jefa de cajas, Encargado de categoría" className="h-10" />}
    </div>
  );
}

export default function RegistroDialog({ open, onOpenChange, meta, registro, onGuardado }) {
  const editando = !!registro;
  const [f, setF] = useState(() => vacio(meta));
  const [manual, setManual] = useState(false);
  const [gente, setGente] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [turno, setTurno] = useState(null);

  useEffect(() => {
    if (!open) return;
    setF(registro ? vacio(meta, registro) : vacio(meta));
    setManual(!!registro && !(registro.conteo_id && registro.resultado === 'pendiente'));
    api.get('/bitacora/mi-turno').then(({ data }) => setTurno(data)).catch(() => {});
  }, [open, registro, meta]);

  useEffect(() => {
    if (!open || !f.sucursal) return;
    api.get('/bitacora/colaboradores', { params: { sucursal: f.sucursal } }).then(({ data }) => setGente(data)).catch(() => setGente([]));
  }, [open, f.sucursal]);

  const auto = useMemo(() => armarDescripcion(f, meta), [f, meta]);
  useEffect(() => { if (!manual) setF((x) => (x.descripcion === auto ? x : { ...x, descripcion: auto })); }, [auto, manual]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setTipo = (t) => setF((x) => ({ ...x, tipo: t, resultado: PRIMER_RESULTADO[t] }));
  const atendido = f.resultado === 'atendida' || f.resultado === 'resuelto';
  const minutos = (() => {
    if (!atendido || !f.hora || !f.hora_llegada) return null;
    const m = (+f.hora_llegada.slice(0, 2) * 60 + +f.hora_llegada.slice(3)) - (+f.hora.slice(0, 2) * 60 + +f.hora.slice(3));
    return m;
  })();

  const guardar = async (otraVez) => {
    if (!f.area) { toast.error('Elige el área'); return; }
    if (f.tipo === 'colaborador' && !f.observacion.trim()) { toast.error('Escribe qué se observó'); return; }
    if (f.tipo !== 'queja' && !f.avisado_nombre.trim()) { toast.error('Indica a quién se avisó'); return; }
    if (minutos != null && minutos < 0) { toast.error('La hora de llegada no puede ser antes del aviso'); return; }
    setGuardando(true);
    try {
      const datos = { ...f };
      if (atendido && !datos.atendio_nombre) { datos.atendio_id = datos.avisado_id; datos.atendio_nombre = datos.avisado_nombre; }
      if (editando) await api.put(`/bitacora/${registro.id}`, datos);
      else await api.post('/bitacora', datos);
      toast.success(editando ? 'Registro actualizado' : 'Registro guardado');
      onGuardado?.();
      if (otraVez) {
        setF(vacio(meta, { tipo: f.tipo, resultado: PRIMER_RESULTADO[f.tipo], sucursal: f.sucursal, fecha: f.fecha, medio: f.medio }));
        setManual(false);
        api.get('/bitacora/mi-turno').then(({ data }) => setTurno(data)).catch(() => {});
      } else onOpenChange(false);
    } catch (e) { toast.error(e?.response?.data?.detail || 'No se pudo guardar'); }
    finally { setGuardando(false); }
  };

  if (!meta) return null;
  const resultados = meta.resultados?.[f.tipo] || {};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[1080px] w-[calc(100vw-1rem)] max-h-[92vh] overflow-y-auto p-0 rounded-2xl" data-testid="bitacora-dialog">
        <DialogHeader className="px-5 pt-5">
          <DialogTitle className="font-heading text-xl">{registro?.conteo_id ? 'Investigar carita triste' : editando ? 'Editar registro' : 'Nuevo registro'}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-4 px-5 pb-5">
          <div className="space-y-4">
            {/* Tipo */}
            <section className="rounded-xl border p-4">
              <p className="text-sm font-semibold mb-2.5">Tipo de registro</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {TIPOS_UI.map((t) => {
                  const on = f.tipo === t.id;
                  return (
                    <button key={t.id} type="button" onClick={() => setTipo(t.id)} data-testid={`bitacora-tipo-${t.id}`}
                      className={`text-left rounded-xl border-2 px-3 py-2.5 transition-colors ${on ? 'bg-[rgba(0,165,223,0.06)]' : 'border-border hover:bg-muted/50'}`}
                      style={on ? { borderColor: TIPO_COLOR[t.id] } : undefined}>
                      <span className="flex items-center gap-2 text-sm font-semibold"><t.icon className="h-4 w-4" style={{ color: TIPO_COLOR[t.id] }} />{meta.tipos[t.id]}</span>
                      <span className="block text-[11px] text-muted-foreground mt-0.5">{t.sub}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Cuándo y dónde */}
            <section className="rounded-xl border p-4">
              <p className="text-sm font-semibold mb-2.5">Cuándo y dónde</p>
              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 sm:grid-cols-4 gap-3">
                <Campo label="Fecha"><Input type="date" value={f.fecha} max={meta.hoy} onChange={(e) => set('fecha', e.target.value)} className="h-10" data-testid="bitacora-fecha" /></Campo>
                <Campo label="Hora"><SelectorHora value={f.hora} onChange={(v) => set('hora', v)} className="h-10" /></Campo>
                <Campo label="Sucursal">
                  <Selector value={f.sucursal} onChange={(v) => setF((x) => ({ ...x, sucursal: v, avisado_id: '', avisado_nombre: '', atendio_id: '', atendio_nombre: '' }))}
                    disabled={!meta.ve_todas} data-testid="bitacora-sucursal">
                    {meta.sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
                  </Selector>
                </Campo>
                <Campo label="Área">
                  <Selector value={f.area} onChange={(v) => set('area', v)} data-testid="bitacora-area">
                    <option value="">Elegir…</option>
                    {meta.areas.map((a) => <option key={a} value={a}>{a}</option>)}
                  </Selector>
                </Campo>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3 mt-3">
                <Campo label="Pasillo o lugar"><Input value={f.ubicacion} onChange={(e) => set('ubicacion', e.target.value)} placeholder="Ej. pasillo 4A" className="h-10" data-testid="bitacora-ubicacion" /></Campo>
                <Campo label={f.tipo === 'queja' ? 'Qué pasó' : 'Qué se observó'}>
                  <Input value={f.observacion} onChange={(e) => set('observacion', e.target.value)} className="h-10" data-testid="bitacora-observacion"
                    placeholder={f.tipo === 'cliente' ? 'a un cliente requiriendo asistencia' : f.tipo === 'colaborador' ? 'Ej. una escalera mal ubicada' : 'Ej. la clienta marcó la carita roja porque no la atendieron'} />
                </Campo>
              </div>
            </section>

            {/* Aviso y resultado */}
            {f.tipo !== 'queja' && (
              <section className="rounded-xl border p-4">
                <p className="text-sm font-semibold mb-2.5">Aviso</p>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-start">
                  <Campo label="Colaborador avisado" hint="De la lista de la tienda: un nombre, una sola forma de escribirlo.">
                    <ElegirPersona key={`av-${f.sucursal}-${open}`} gente={gente} id={f.avisado_id} nombre={f.avisado_nombre} placeholder="Buscar colaborador…" testid="bitacora-avisado"
                      onChange={(id, nombre) => setF((x) => ({ ...x, avisado_id: id, avisado_nombre: nombre }))} />
                  </Campo>
                  <Campo label="Medio">
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(meta.medios).map(([k, v]) => (
                        <button key={k} type="button" onClick={() => set('medio', k)} data-testid={`bitacora-medio-${k}`}
                          className={`h-10 rounded-lg border px-3 text-sm ${f.medio === k ? 'bg-[#1e395e] text-white border-[#1e395e]' : 'hover:bg-muted/50'}`}>{v.charAt(0).toUpperCase() + v.slice(1)}</button>
                      ))}
                    </div>
                  </Campo>
                </div>
              </section>
            )}

            <section className="rounded-xl border p-4">
              <p className="text-sm font-semibold mb-2.5">{f.tipo === 'queja' ? 'Resultado de la investigación' : 'Resultado'}</p>
              <div className="flex flex-wrap gap-1.5 mb-3">
                {Object.entries(resultados).map(([k, v]) => (
                  <button key={k} type="button" onClick={() => set('resultado', k)} data-testid={`bitacora-resultado-${k}`}
                    className={`h-10 rounded-lg border px-4 text-sm ${f.resultado === k ? 'bg-[#1e395e] text-white border-[#1e395e]' : 'hover:bg-muted/50'}`}>{v}</button>
                ))}
              </div>
              {atendido && (
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-3 items-end">
                  <Campo label="¿Quién atendió?">
                    <ElegirPersona key={`at-${f.sucursal}-${open}`} gente={gente} id={f.atendio_id || f.avisado_id} nombre={f.atendio_nombre || f.avisado_nombre} placeholder="El mismo avisado"
                      onChange={(id, nombre) => setF((x) => ({ ...x, atendio_id: id, atendio_nombre: nombre }))} />
                  </Campo>
                  <Campo label="Hora de llegada"><SelectorHora value={f.hora_llegada} onChange={(v) => set('hora_llegada', v)} className="h-10" /></Campo>
                  {minutos != null && (
                    <span className={`h-10 inline-flex items-center rounded-lg px-3 text-sm font-semibold ${minutos < 0 ? 'bg-red-50 text-red-600' : 'bg-[rgba(22,163,74,0.1)] text-[#16a34a]'}`}>
                      {minutos < 0 ? 'Antes del aviso' : `Respuesta: ${minutos} min`}
                    </span>
                  )}
                </div>
              )}
              {f.tipo === 'cliente' && atendido && (
                <Campo label="¿Qué llevó el cliente? (opcional)" className="mt-3">
                  <Input value={f.llevo} onChange={(e) => set('llevo', e.target.value)} className="h-10" placeholder="Ej. una caja de tornillos" />
                </Campo>
              )}
            </section>

            {/* Descripción */}
            <section className="rounded-xl border p-4">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold">Descripción</p>
                {manual
                  ? <Button size="sm" variant="ghost" className="h-8" onClick={() => setManual(false)}><Wand2 className="h-3.5 w-3.5 mr-1" /> Volver a armarla sola</Button>
                  : <Button size="sm" variant="ghost" className="h-8" onClick={() => setManual(true)}><Pencil className="h-3.5 w-3.5 mr-1" /> Editar texto</Button>}
              </div>
              <Textarea value={f.descripcion} readOnly={!manual} onChange={(e) => set('descripcion', e.target.value)} rows={3}
                className={manual ? '' : 'bg-muted/40'} data-testid="bitacora-descripcion" />
              {!manual && <p className="text-[11px] text-muted-foreground mt-1.5">Se arma sola con los datos, con la misma redacción del Excel.</p>}
            </section>

            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
              <Button variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>Cancelar</Button>
              {!editando && <Button variant="outline" className="rounded-xl" disabled={guardando} onClick={() => guardar(true)} data-testid="bitacora-guardar-nuevo">Guardar y nuevo</Button>}
              <Button className="rounded-xl bg-[#1e395e] hover:bg-[#162c49] text-white" disabled={guardando} onClick={() => guardar(false)} data-testid="bitacora-guardar">
                {guardando && <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />} Guardar
              </Button>
            </div>
          </div>

          {/* Mi turno */}
          <aside className="hidden lg:block space-y-3">
            <div className="rounded-xl border p-4">
              <p className="text-sm font-semibold mb-3">Mi turno · hoy</p>
              <div className="grid grid-cols-2 gap-2">
                {[['Registros', turno?.registros], ['Sin atender', turno?.sin_atender],
                  ['Respuesta prom.', turno?.respuesta_prom != null ? `${turno.respuesta_prom} min` : '—'], ['Abiertos', turno?.abiertos]].map(([l, v]) => (
                  <div key={l} className="rounded-lg bg-muted/50 p-2.5">
                    <p className="text-[11px] text-muted-foreground">{l}</p>
                    <p className="font-heading text-lg font-semibold leading-tight">{v ?? 0}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-xl border p-4">
              <p className="text-sm font-semibold mb-2">Últimos registros</p>
              {!turno?.ultimos?.length && <p className="text-xs text-muted-foreground">Todavía nada hoy.</p>}
              <div className="space-y-2">
                {turno?.ultimos?.map((r) => (
                  <div key={r.id} className="text-xs border-b last:border-0 pb-2 last:pb-0">
                    <div className="flex justify-between gap-2"><span className="font-semibold">{meta.tipos[r.tipo]}</span><span className="text-muted-foreground">{r.hora}</span></div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-muted-foreground truncate">{nombreSucursal(meta, r.sucursal)} · {r.area}</span>
                      <ResultadoChip r={r} meta={meta} />
                    </div>
                  </div>
                ))}
              </div>
              {turno?.ultimos?.length > 0 && <p className="text-[11px] text-muted-foreground mt-2">Hoy, {fechaCorta(meta.hoy)}</p>}
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
