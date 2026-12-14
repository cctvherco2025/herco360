import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Loader2, CalendarClock, Bell, AlarmClock, TriangleAlert, ChevronDown } from 'lucide-react';
import api from '@/lib/api';
import { fmtHora } from '@/lib/time';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { NativeSelect } from '@/components/recorridos/RecorridoWizard';
import { fechaCorta } from '@/components/CalendarioFecha';
import SelectorHora from '@/components/SelectorHora';
import { FRECUENCIAS, Buscador, BuscadorVarios } from '@/components/mantenimiento/comunes';
import { CodigoChip } from '@/components/activos/comunes';

/* Programar el mantenimiento de un equipo en una sola ventana: checklist,
   cada cuánto, desde cuándo y quién lo hace. Los avisos se dicen en palabras
   y lo demás viene puesto (en "Más opciones"). Crea una planificación activa
   con ese equipo. */
const FRECS = ['semanal', 'quincenal', 'mensual', 'trimestral', 'semestral', 'anual'];
const CADA = {
  semanal: 'Cada semana', quincenal: 'Cada 2 semanas', mensual: 'Cada mes', trimestral: 'Cada 3 meses', semestral: 'Cada 6 meses', anual: 'Cada año',
};
const AVISOS = [[0, 'El día que toca'], [1, '1 día antes'], [3, '3 días antes'], [7, '1 semana antes']];
const RECORDATORIOS = [[24, '1 día antes de vencer'], [4, 'Unas horas antes de vencer'], [0, 'Sin recordatorio']];
const PLAZOS = [[24, '1 día'], [48, '2 días'], [72, '3 días'], [168, '1 semana']];

const manana = () => {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const nombreCorto = (n) => (n || '').trim().split(/\s+/).slice(0, 2).join(' ');

let opcionesCache = null;

function Aviso({ icon: Icon, rojo, titulo, ayuda, children }) {
  return (
    <div className="grid grid-cols-[32px_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 py-2 sm:grid-cols-[32px_minmax(0,1fr)_210px]">
      <span className={`grid h-8 w-8 place-items-center rounded-[10px] ${rojo ? 'bg-[rgba(220,38,38,0.1)] text-[#dc2626]' : 'bg-muted text-[#1e395e] dark:text-[#3cbef6]'}`}><Icon className="h-4 w-4" /></span>
      <p className="text-[13.5px] leading-snug">{titulo}<span className="block text-xs text-muted-foreground">{ayuda}</span></p>
      <div className="col-start-2 sm:col-start-3">{children}</div>
    </div>
  );
}

export default function ProgramarMantenimiento({ open, onOpenChange, activo, onSaved }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [op, setOp] = useState(opcionesCache);
  const [g, setG] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setG((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    if (!open) return;
    api.get('/mantenimiento/opciones').then(({ data }) => { opcionesCache = data; setOp(data); })
      .catch((e) => { toast.error(e?.response?.data?.detail || 'No se pudieron cargar las opciones'); onOpenChange(false); });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const responden = useMemo(() => (op?.usuarios || []).filter((u) => u.responde), [op]);
  // supervisores: de cualquier departamento (trabajos en conjunto entre áreas)
  const supervisan = useMemo(() => op?.supervisores || (op?.usuarios || []).filter((u) => u.supervisa), [op]);
  // para los buscadores: el cargo y el área debajo del nombre (también se buscan)
  const sub = (u) => [u.position, u.area].filter(Boolean).join(' · ');
  const opResponden = useMemo(() => responden.map((u) => ({ id: u.id, label: u.name, sub: sub(u) })), [responden]);
  const opSupervisan = useMemo(() => supervisan.map((u) => ({
    id: u.id, label: u.id === user?.id ? `Ti (${nombreCorto(u.name)})` : u.name, sub: [u.position, u.departamento].filter(Boolean).join(' · '),
  })), [supervisan, user]);

  // valores de partida cada vez que se abre
  useEffect(() => {
    if (!open || !op) return;
    const yoSupervisa = supervisan.some((u) => u.id === user?.id);
    setG({
      checklist_id: op.checklists[0]?.id || '', frecuencia: 'mensual', inicio: manana(),
      responsable_id: responden[0]?.id || '', supervisor_ids: yoSupervisa ? [user.id] : (supervisan[0] ? [supervisan[0].id] : []),
      aviso_previo_dias: 0, recordatorio_horas: 24, hora: '08:00', horas_plazo: 48, acepta_tardias: true,
      fin_tipo: 'nunca', fin_valor: '',
    });
  }, [open, op, responden, supervisan, user]);

  const puede = !!op && !!activo && op.activos.some((a) => a.id === activo.id);
  const chk = op?.checklists.find((c) => c.id === g?.checklist_id);
  const resp = responden.find((u) => u.id === g?.responsable_id);
  const plazo = PLAZOS.find(([h]) => h === Number(g?.horas_plazo))?.[1] || `${g?.horas_plazo} horas`;
  const quien = resp ? nombreCorto(resp.name) : 'Quien lo hace';

  const guardar = async () => {
    if (!g.checklist_id) { toast.error('Elige el checklist'); return; }
    if (!g.responsable_id) { toast.error('Elige quién lo hace'); return; }
    if (!g.supervisor_ids.length) { toast.error('Elige a quién se avisa si se vence o hay una falla'); return; }
    if (g.fin_tipo === 'fecha' && !g.fin_valor) { toast.error('Elige la fecha en que termina'); return; }
    setSaving(true);
    try {
      const { data } = await api.post('/mantenimiento/planes', {
        nombre: `${activo.nombre} · ${chk?.nombre || 'Mantenimiento'}`.slice(0, 120), descripcion: '',
        supervisor_ids: g.supervisor_ids, responsable_id: g.responsable_id, inicio: g.inicio, frecuencia: g.frecuencia,
        fin_tipo: g.fin_tipo, fin_valor: g.fin_tipo === 'fecha' ? g.fin_valor : null,
        definiciones: [{
          checklist_id: g.checklist_id, activo_id: activo.id, dia_ciclo: 1, hora: g.hora, horas_plazo: Number(g.horas_plazo),
          acepta_tardias: g.acepta_tardias, aviso_previo_dias: Number(g.aviso_previo_dias), recordatorio_horas: Number(g.recordatorio_horas),
        }],
      }, { params: { activar: true } });
      toast.success(`Mantenimiento programado (${data.numero})`);
      onOpenChange(false);
      onSaved?.(data);
    } catch (e) { toast.error(e?.response?.data?.detail || 'No se pudo programar'); }
    finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* sin foco automático: si no, la X sale con el anillo azul al abrir */}
      <DialogContent className="w-[min(600px,100%)] max-w-none max-h-[92vh] overflow-y-auto rounded-[22px]" data-testid="programar-dialog"
        onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle className="font-heading text-xl">Programar mantenimiento</DialogTitle>
          <DialogDescription>Se repite solo y avisa a quien lo hace.</DialogDescription>
        </DialogHeader>
        {activo && (
          <div className="flex items-start gap-2 text-sm">
            <CodigoChip codigo={activo.codigo} />
            {/* nombre y sucursal corren como texto: si no caben, la sucursal baja sin dejar el punto suelto */}
            <p className="min-w-0 pt-px"><span className="font-medium">{activo.nombre}</span>
              {activo.sucursal && <span className="text-muted-foreground"> · {activo.sucursal}</span>}</p>
          </div>
        )}
        {!op || !g ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Cargando…</p>
        ) : !puede ? (
          <p className="rounded-xl bg-muted px-4 py-3 text-sm">Solo quien administra este equipo puede programar su mantenimiento.</p>
        ) : !op.checklists.length ? (
          <div className="rounded-xl bg-muted px-4 py-4 text-sm">
            <p>Primero crea el checklist con las preguntas del mantenimiento.</p>
            <Button onClick={() => navigate('/mantenimiento/checklists')} className="mt-3 rounded-xl bg-[#1e395e] text-white hover:bg-[#162c49]">Crear checklist</Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pg-checklist">Checklist</Label>
              <NativeSelect id="pg-checklist" value={g.checklist_id} onChange={(v) => set('checklist_id', v)} data-testid="pg-checklist">
                {op.checklists.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {c.preguntas} pregunta{c.preguntas === 1 ? '' : 's'}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <p className="text-sm font-medium">Cada cuánto</p>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Cada cuánto">
                {FRECS.map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={g.frecuencia === f} onClick={() => set('frecuencia', f)}
                    className={`min-h-10 rounded-[10px] border px-1 text-[13.5px] font-medium transition-colors ${g.frecuencia === f ? 'border-transparent bg-[#1e395e] text-white' : 'bg-card text-muted-foreground hover:text-foreground'}`}
                    data-testid={`pg-frec-${f}`}>{FRECUENCIAS[f]}</button>
                ))}
              </div>
            </div>
            {/* en teléfono, uno debajo del otro: lado a lado no caben la fecha ni el nombre */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pg-inicio">Empieza</Label>
                <Input id="pg-inicio" type="date" value={g.inicio} onChange={(e) => set('inicio', e.target.value)} className="h-11" data-testid="pg-inicio" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pg-resp">Quién lo hace</Label>
                <Buscador id="pg-resp" value={g.responsable_id} onChange={(v) => set('responsable_id', v)} testid="pg-responsable"
                  opciones={opResponden} placeholder={responden.length ? 'Elegir…' : 'Nadie tiene Mis mantenimientos'}
                  vacio="Nadie con ese nombre" disabled={!responden.length} />
              </div>
            </div>
            <p className="flex gap-2.5 rounded-xl bg-[rgba(0,165,223,0.09)] px-3.5 py-3 text-[13.5px] text-[#1e395e] dark:text-[#3cbef6]" data-testid="pg-frase">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-[#00a5df]" />
              <span><b>{CADA[g.frecuencia]}</b> desde el {fechaCorta(g.inicio)}, a las {fmtHora(g.hora)}. {quien} tendrá {plazo} para hacerlo.</span>
            </p>

            <div className="border-t pt-3">
              <p className="mb-1 flex items-center gap-2 text-sm font-semibold"><Bell className="h-4 w-4 text-[#00a5df]" /> Quién se entera</p>
              <Aviso icon={Bell} titulo={`${quien} recibe el aviso`} ayuda="Le aparece en Por hacer y en sus notificaciones">
                <NativeSelect value={String(g.aviso_previo_dias)} onChange={(v) => set('aviso_previo_dias', Number(v))} className="h-10" aria-label="Cuándo avisar" data-testid="pg-aviso">
                  {AVISOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </NativeSelect>
              </Aviso>
              <Aviso icon={AlarmClock} titulo="Si no lo ha hecho, se le recuerda" ayuda="Solo si sigue pendiente">
                <NativeSelect value={String(g.recordatorio_horas)} onChange={(v) => set('recordatorio_horas', Number(v))} className="h-10" aria-label="Recordatorio" data-testid="pg-recordatorio">
                  {RECORDATORIOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </NativeSelect>
              </Aviso>
              <Aviso icon={TriangleAlert} rojo titulo="Si se vence o marca una falla, se avisa a" ayuda={`Además de a ${quien}`}>
                <BuscadorVarios value={g.supervisor_ids} onChange={(v) => set('supervisor_ids', v)} testid="pg-supervisor"
                  opciones={opSupervisan} placeholder={supervisan.length ? 'Elegir…' : 'Nadie tiene Planificaciones'}
                  agregar="Agregar otra persona…" />
              </Aviso>
            </div>

            <details className="group border-t pt-2">
              <summary className="flex min-h-[36px] cursor-pointer list-none items-center justify-between text-sm font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
                Más opciones <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Hora</Label><SelectorHora value={g.hora} onChange={(v) => set('hora', v)} className="h-11" /></div>
                <div className="space-y-1.5"><Label htmlFor="pg-plazo">Plazo para hacerlo</Label>
                  <NativeSelect id="pg-plazo" value={String(g.horas_plazo)} onChange={(v) => set('horas_plazo', Number(v))}>
                    {PLAZOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </NativeSelect></div>
                <div className="space-y-1.5"><Label htmlFor="pg-tarde">Entrega tarde</Label>
                  <NativeSelect id="pg-tarde" value={g.acepta_tardias ? 'si' : 'no'} onChange={(v) => set('acepta_tardias', v === 'si')}>
                    <option value="si">Se acepta</option><option value="no">No se acepta</option>
                  </NativeSelect></div>
                <div className="space-y-1.5"><Label htmlFor="pg-fin">Termina</Label>
                  <NativeSelect id="pg-fin" value={g.fin_tipo} onChange={(v) => set('fin_tipo', v)}>
                    <option value="nunca">Nunca</option><option value="fecha">En una fecha</option>
                  </NativeSelect></div>
                {g.fin_tipo === 'fecha' && (
                  <div className="col-span-2 space-y-1.5"><Label htmlFor="pg-fin-fecha">Fecha en que termina</Label>
                    <Input id="pg-fin-fecha" type="date" value={g.fin_valor} onChange={(e) => set('fin_valor', e.target.value)} className="h-11" /></div>
                )}
              </div>
            </details>

            <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">Cancelar</Button>
              <Button onClick={guardar} disabled={saving} className="rounded-xl bg-[#1e395e] text-white hover:bg-[#162c49] sm:min-w-[200px]" data-testid="pg-activar">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Activar mantenimiento'}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
