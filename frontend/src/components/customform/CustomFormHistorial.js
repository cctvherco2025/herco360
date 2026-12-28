import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'sonner';
import { Eye, Calendar, User as UserIcon, ClipboardList, Download, Loader2, Info, Trash2, Store, Tag, Paperclip, Pencil } from 'lucide-react';
import { enPdf } from '@/lib/progreso';
import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { generateCustomFormPdf } from '@/lib/customFormPdf';
import { urlMapa } from '@/lib/formularios';
import { ESTRATEGIA_COLOR } from '@/lib/promoEstrategia';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import PhotoZoomDialog, { ZOOM_IMG_CLASS } from '@/components/PhotoZoomDialog';
import { confirmar } from '@/components/ConfirmDialog';

// Adjuntos que no son imagen (formularios del constructor nuevo).
export async function descargarArchivo(formId, respId, a) {
  try {
    const res = await api.get(`/formularios-v2/${formId}/respuestas/${respId}/archivo/${a.id}`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement('a');
    link.href = url; link.download = a.nombre || 'archivo';
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e) { toast.error('No se pudo descargar el archivo'); }
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

export function AuthedImg({ url, className, onClick }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true; let objUrl;
    setSrc(null); setFailed(false);
    api.get(url, { responseType: 'blob' }).then((res) => {
      if (!active) return;
      objUrl = URL.createObjectURL(res.data);
      setSrc(objUrl);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (objUrl) URL.revokeObjectURL(objUrl); };
  }, [url]);
  if (failed) {
    return (
      <div className={`${className} bg-muted grid place-items-center text-center text-[10px] leading-tight text-muted-foreground px-1`}>
        No se pudo<br />cargar la imagen
      </div>
    );
  }
  if (!src) return <div className={`${className} bg-muted animate-pulse`} />;
  return <img src={src} alt="Evidencia" className={className} onClick={onClick} />;
}

async function fetchRespPhotosAsDataUrls(formId, respId, respDoc) {
  const map = {};
  const ids = [
    ...(respDoc.general_photos || []).map((p) => p.id),
    ...(respDoc.entries || []).flatMap((e) => (e.photos || []).map((p) => p.id)),
  ];
  await Promise.all(ids.map(async (photoId) => {
    try {
      const res = await api.get(`/formularios-custom/${formId}/respuestas/${respId}/foto/${photoId}`, { responseType: 'blob' });
      map[photoId] = await blobToDataUrl(res.data);
    } catch (e) { /* si una foto falla, el PDF sigue sin ella */ }
  }));
  return map;
}

const exportResponsePdf = (...a) => enPdf(() => armarResponsePdf(...a));
async function armarResponsePdf(formId, formTitulo, hasScoring, respId, cached) {
  const respDoc = cached || (await api.get(`/formularios-custom/${formId}/respuestas/${respId}`)).data;
  const photoMap = await fetchRespPhotosAsDataUrls(formId, respId, respDoc);
  const rows = (respDoc.entries || []).map((e) => ({
    ...e, scored: e.max > 0, photos: (e.photos || []).map((p) => ({ dataUrl: photoMap[p.id] })).filter((p) => p.dataUrl),
  }));
  await generateCustomFormPdf({
    formTitulo,
    meta: {
      respondent: respDoc.respondent_name, fecha: (respDoc.created_at || '').slice(0, 10),
      sucursal: respDoc.sucursal, socializo: respDoc.socializo, categoria: respDoc.categoria,
    },
    rows, hasScoring, totalScore: respDoc.total_score, totalMax: respDoc.total_max,
    generalPhotos: (respDoc.general_photos || []).map((p) => ({ dataUrl: photoMap[p.id] })).filter((p) => p.dataUrl),
  });
}

function DetailDialog({ formId, formTitulo, hasScoring, id, onClose, puedeExportar }) {
  const [resp, setResp] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!id) { setResp(null); return; }
    api.get(`/formularios-custom/${formId}/respuestas/${id}`).then(({ data }) => setResp(data)).catch(() => toast.error('No se pudo cargar la respuesta'));
  }, [formId, id]);

  const download = async () => {
    if (!resp) return;
    setExporting(true);
    try { await exportResponsePdf(formId, formTitulo, hasScoring, resp.id, resp); }
    catch (e) { toast.error('No se pudo generar el PDF'); }
    finally { setExporting(false); }
  };

  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[600px] rounded-[22px] max-h-[88vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-2 flex-row items-center justify-between gap-3 pr-10">
          <DialogTitle className="font-heading">Respuesta</DialogTitle>
          {resp && puedeExportar && (
            <button onClick={download} disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50 shrink-0">
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              {exporting ? 'Generando…' : 'Descargar PDF'}
            </button>
          )}
        </DialogHeader>
        {!resp ? (
          <div className="px-6 pb-8 text-sm text-muted-foreground">Cargando…</div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto px-6 pb-6 space-y-3">
            <div className="flex items-center gap-2">
              <Avatar className="h-7 w-7"><AvatarImage src={resp.respondent_avatar} /><AvatarFallback>{resp.respondent_name?.[0]}</AvatarFallback></Avatar>
              <span className="text-sm">{resp.respondent_name}</span>
              <span className="text-xs text-muted-foreground ml-auto">{(resp.created_at || '').slice(0, 10)}</span>
            </div>
            {hasScoring && resp.total_max > 0 && (
              <p className="text-sm font-semibold">{resp.total_score}/{resp.total_max} pts ({resp.percent}%)</p>
            )}
            {resp.sucursal && (
              <div className="rounded-xl border p-3 space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Datos Generales</p>
                <p className="text-sm">Sucursal: <span className="font-medium">{resp.sucursal}</span></p>
                {resp.categoria && <p className="text-sm">Categoría: <span className="font-medium">{resp.categoria}</span></p>}
                <p className="text-sm">Socializó las promociones: <span className="font-medium">{resp.socializo ? 'Sí' : 'No'}</span></p>
                {resp.general_photos?.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {resp.general_photos.map((p) => (
                      <AuthedImg key={p.id} url={`/formularios-custom/${formId}/respuestas/${resp.id}/foto/${p.id}`}
                        className="h-16 w-16 rounded-lg object-cover border cursor-pointer"
                        onClick={() => setZoom(`/formularios-custom/${formId}/respuestas/${resp.id}/foto/${p.id}`)} />
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="space-y-2">
              {resp.entries.map((e) => (
                <div key={e.id} className="rounded-xl border p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium">
                      {e.titulo}
                      {e.etiqueta && (
                        <span className="ml-2 align-middle rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ background: ESTRATEGIA_COLOR[e.estrategia] || ESTRATEGIA_COLOR.mixta }}>{e.etiqueta}</span>
                      )}
                    </p>
                    {e.max > 0 && <span className="text-xs font-bold shrink-0">{e.score}/{e.max}</span>}
                  </div>
                  <p className="text-xs text-muted-foreground">{e.seccion}</p>
                  {Array.isArray(e.respuesta) && e.opciones_total?.length ? (
                    // Pregunta agrupada por marca: cada línea con ✓ (rotulada) o ✗ (no rotulada)
                    <ul className="mt-1.5 space-y-0.5">
                      {e.opciones_total.map((op) => {
                        const ok = e.respuesta.includes(op);
                        return (
                          <li key={op} className="text-sm flex items-start gap-1.5">
                            <span className={`font-bold ${ok ? 'text-[#16a34a]' : 'text-[#dc2626]'}`}>{ok ? '✓' : '✗'}</span>
                            <span className={ok ? '' : 'text-muted-foreground'}>{op}</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : Array.isArray(e.respuesta) ? (
                    e.respuesta.length > 0 && <p className="text-sm mt-1 whitespace-pre-line">{e.respuesta.join(e.tipo === 'matriz' ? '\n' : ', ')}</p>
                  ) : (e.respuesta && <p className="text-sm mt-1 whitespace-pre-line">{e.respuesta}</p>)}
                  {e.tipo === 'ubicacion' && e.valor && (
                    <a href={urlMapa(e.valor)} target="_blank" rel="noreferrer" className="text-xs underline text-[#1e395e] dark:text-[#3cbef6]">Ver en el mapa</a>
                  )}
                  {e.note && <p className="text-xs text-muted-foreground italic mt-1">"{e.note}"</p>}
                  {e.photos?.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {e.photos.map((p) => (
                        <AuthedImg key={p.id} url={`/formularios-custom/${formId}/respuestas/${resp.id}/foto/${p.id}`}
                          className="h-16 w-16 rounded-lg object-cover border cursor-pointer"
                          onClick={() => setZoom(`/formularios-custom/${formId}/respuestas/${resp.id}/foto/${p.id}`)} />
                      ))}
                    </div>
                  )}
                  {e.archivos?.length > 0 && (
                    <div className="flex flex-col gap-1.5 mt-2">
                      {e.archivos.map((a) => (
                        <button key={a.id} type="button" onClick={() => descargarArchivo(formId, resp.id, a)}
                          className="self-start inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-muted">
                          <Paperclip className="h-3.5 w-3.5" /> {a.nombre || 'Archivo'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
      <PhotoZoomDialog open={!!zoom} onClose={() => setZoom(null)}>
        {zoom && <AuthedImg url={zoom} className={ZOOM_IMG_CLASS} />}
      </PhotoZoomDialog>
    </Dialog>
  );
}

export default function CustomFormHistorial({ schema, canSeeAll, canManage }) {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [exportingId, setExportingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [clearing, setClearing] = useState(false);
  const busy = clearing || deletingId != null;
  // Constructor nuevo: cada acción sale de la pestaña Permisos del formulario
  const nuevo = schema.esquema === 2;
  const puedeExportar = !nuevo || !!schema.mis_permisos?.exportar;
  const puedeModificar = nuevo && !!schema.mis_permisos?.modificar;

  const load = useCallback(async () => {
    setLoading(true);
    try { const { data } = await api.get(`/formularios-custom/${schema.id}/respuestas`); setRows(data); }
    catch (e) { toast.error('No se pudieron cargar las respuestas'); }
    finally { setLoading(false); }
  }, [schema.id]);

  useEffect(() => { load(); }, [load]);

  const quickDownload = async (e, id) => {
    e.stopPropagation();
    setExportingId(id);
    try { await exportResponsePdf(schema.id, schema.titulo, schema.has_scoring, id, null); }
    catch (err) { toast.error('No se pudo generar el PDF'); }
    finally { setExportingId(null); }
  };

  const removeOne = async (r) => {
    const fecha = (r.created_at || '').slice(0, 10);
    setDeletingId(r.id);
    const ok = await confirmar({
      tipo: 'danger',
      titulo: '¿Eliminar respuesta?',
      mensaje: <>Se eliminará la respuesta de <b>{r.respondent_name}</b>{fecha ? <> del <b>{fecha}</b></> : null}, junto con sus fotos. Esta acción no se puede deshacer.</>,
      textoConfirmar: 'Eliminar',
      textoCargando: 'Eliminando…',
      textoExito: 'Respuesta eliminada',
      accion: () => api.delete(`/formularios-custom/${schema.id}/respuestas/${r.id}`),
    });
    setDeletingId(null);
    if (ok) setRows((rs) => rs.filter((x) => x.id !== r.id));
  };

  const clearAll = async () => {
    setClearing(true);
    let borradas = 0;
    const ok = await confirmar({
      tipo: 'danger',
      titulo: '¿Vaciar historial?',
      mensaje: <>Se eliminan las <b>{rows.length} {rows.length === 1 ? 'respuesta' : 'respuestas'}</b> de <b>{schema.titulo}</b>. El formulario queda activo para recibir nuevas. Esta acción no se puede deshacer.</>,
      textoConfirmar: 'Vaciar historial',
      textoCargando: 'Vaciando…',
      accion: async () => { const { data } = await api.delete(`/formularios-custom/${schema.id}/respuestas`); borradas = data.deleted; },
    });
    setClearing(false);
    if (ok) { setRows([]); toast.success(`Historial vaciado (${borradas} respuestas)`); }
  };

  return (
    <div>
      {!canSeeAll && (
        <div className="flex items-center gap-2 rounded-xl bg-muted/50 text-muted-foreground text-xs px-3 py-2 mb-4">
          <Info className="h-3.5 w-3.5 shrink-0" /> Solo ves las respuestas que tú mismo enviaste.
        </div>
      )}

      {canManage && rows.length > 0 && (
        <div className="flex justify-end mb-3">
          <button onClick={clearAll} disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#dc2626]/30 px-3 py-1.5 text-xs font-medium text-[#dc2626] hover:bg-[rgba(220,38,38,0.08)] disabled:opacity-50 transition-colors"
            data-testid="customform-historial-clear">
            <Trash2 className="h-3.5 w-3.5" /> Vaciar historial
          </button>
        </div>
      )}

      {loading && <p className="text-sm text-muted-foreground text-center py-6">Cargando…</p>}
      {!loading && rows.length === 0 && (
        <div className="rounded-[18px] bg-card border shadow-card p-10 text-center">
          <ClipboardList className="h-8 w-8 mx-auto text-muted-foreground/40 mb-2" />
          <p className="text-sm text-muted-foreground">Sin respuestas todavía</p>
        </div>
      )}

      <div className="space-y-2">
        {rows.map((r) => (
          <motion.div key={r.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            role="button" tabIndex={0} onClick={() => setOpenId(r.id)}
            className="w-full flex items-center gap-3 rounded-[16px] bg-card border shadow-card p-4 text-left hover:shadow-cardmd transition-shadow cursor-pointer">
            <Avatar className="h-8 w-8"><AvatarImage src={r.respondent_avatar} /><AvatarFallback>{r.respondent_name?.[0]}</AvatarFallback></Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium flex items-center gap-1.5"><UserIcon className="h-3.5 w-3.5 text-muted-foreground" />{r.respondent_name}</p>
              <p className="text-xs text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" />{(r.created_at || '').slice(0, 10)}</span>
                {/* Tienda: la sucursal que eligió al responder (Promociones) o, si no hay, la de su perfil */}
                {(r.sucursal || r.respondent_sucursal) && (
                  <span className="inline-flex items-center gap-1" data-testid="customform-historial-tienda"><Store className="h-3 w-3" />{r.sucursal || r.respondent_sucursal}</span>
                )}
                {r.categoria && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(22,163,74,0.12)] text-[#16a34a] px-2 py-0.5 font-medium" data-testid="customform-historial-categoria">
                    <Tag className="h-3 w-3" />{r.categoria}
                  </span>
                )}
              </p>
            </div>
            {schema.has_scoring && r.total_max > 0 && (
              <span className="text-sm font-semibold shrink-0">{r.percent}%</span>
            )}
            {puedeModificar && r.esquema === 2 && (
              <Link to={`/formularios/v2/${schema.id}/respuestas/${r.id}/modificar`} onClick={(e) => e.stopPropagation()} title="Modificar respuesta"
                className="p-2 rounded-lg hover:bg-muted text-muted-foreground shrink-0"><Pencil className="h-4 w-4" /></Link>
            )}
            {puedeExportar && (
              <button onClick={(e) => quickDownload(e, r.id)} disabled={exportingId === r.id} title="Descargar PDF"
                className="p-2 rounded-lg hover:bg-muted text-muted-foreground shrink-0 disabled:opacity-50">
                {exportingId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              </button>
            )}
            {(canManage || (!nuevo && r.respondent_id === user?.id)) && (
              <button
                onClick={(e) => { e.stopPropagation(); removeOne(r); }}
                disabled={deletingId === r.id} title="Eliminar respuesta"
                className="p-2 rounded-lg hover:bg-[rgba(220,38,38,0.08)] text-muted-foreground hover:text-[#dc2626] shrink-0 disabled:opacity-50 transition-colors"
                data-testid="customform-historial-delete-row">
                {deletingId === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </button>
            )}
            <Eye className="h-4 w-4 text-muted-foreground shrink-0" />
          </motion.div>
        ))}
      </div>

      <DetailDialog formId={schema.id} formTitulo={schema.titulo} hasScoring={schema.has_scoring} id={openId} onClose={() => setOpenId(null)} puedeExportar={puedeExportar} />

    </div>
  );
}
