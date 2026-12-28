import { useState, useRef, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { compressImage } from '@/lib/flosPhoto';
import { fotoGuardar, fotosLeer, fotosBorrar } from '@/lib/idbDraft';

// Fotos de un formulario en curso. Cada una se guarda en el teléfono apenas se
// toma: al abrir la cámara, Android puede cerrar Chrome por falta de memoria
// («Memoria insuficiente…») y antes se perdían todas (2026-12-28).
// Para gastar menos memoria no se guarda la foto como texto (dataUrl), solo un
// enlace a la copia en disco; `dataUrl` conserva el nombre porque así la leen
// las vistas previas y los PDF.
//   photos: { [pregunta]: [{ localId, blob, dataUrl, name }] }
export function useFotosBorrador(grupo) {
  const [photos, setPhotos] = useState({});
  const enlaces = useRef(new Map()); // localId -> enlace de la vista previa
  const consecutivo = useRef(0);
  const avisado = useRef(false);
  const sinGuardar = useRef(null); // id del envío cuando no hay localStorage

  const armar = useCallback(({ localId, blob, name }) => {
    if (!enlaces.current.has(localId)) enlaces.current.set(localId, URL.createObjectURL(blob));
    return { localId, blob, name, dataUrl: enlaces.current.get(localId) };
  }, []);

  useEffect(() => {
    const mapa = enlaces.current;
    return () => { mapa.forEach((u) => URL.revokeObjectURL(u)); mapa.clear(); };
  }, []);

  const agregar = useCallback(async (id, file) => {
    const { blob } = await compressImage(file, { soloBlob: true });
    consecutivo.current += 1;
    // el localId ordena: hora + consecutivo
    const localId = `${Date.now()}-${String(consecutivo.current).padStart(4, '0')}-${Math.random().toString(36).slice(2, 7)}`;
    let foto = { localId, id, blob, name: file.name };
    try {
      foto = (await fotoGuardar(grupo, foto)) || foto;
    } catch (e) {
      if (!avisado.current) {
        avisado.current = true;
        toast.warning('Este teléfono no pudo guardar las fotos: envía el formulario sin cerrar la página');
      }
    }
    const lista = armar(foto);
    setPhotos((p) => ({ ...p, [id]: [...(p[id] || []), lista] }));
  }, [grupo, armar]);

  const soltar = (localId) => {
    const u = enlaces.current.get(localId);
    if (u) { URL.revokeObjectURL(u); enlaces.current.delete(localId); }
  };

  const quitar = useCallback((id, localId) => {
    setPhotos((p) => ({ ...p, [id]: (p[id] || []).filter((f) => f.localId !== localId) }));
    fotosBorrar(grupo, localId).catch(() => {});
    soltar(localId);
  }, [grupo]);

  // Quita todas las fotos de una pregunta o hallazgo.
  const quitarTodas = useCallback((id, lista) => {
    setPhotos((p) => { const n = { ...p }; delete n[id]; return n; });
    (lista || []).forEach((f) => { fotosBorrar(grupo, f.localId).catch(() => {}); soltar(f.localId); });
  }, [grupo]);

  // Los enlaces no se sueltan aquí: el resumen y el PDF de lo recién enviado
  // los siguen usando; se sueltan al salir de la pantalla.
  const limpiar = useCallback(() => {
    try { localStorage.removeItem(`${grupo}-envio`); } catch (e) {}
    sinGuardar.current = null;
    setPhotos({});
    fotosBorrar(grupo).catch(() => {});
  }, [grupo]);

  // Identifica el formulario en curso: si se envía dos veces (doble toque, o se
  // recargó la página a medio envío), el servidor guarda uno solo.
  const envioId = useCallback(() => {
    if (sinGuardar.current) return sinGuardar.current;
    const nuevo = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    try {
      const k = `${grupo}-envio`;
      const v = localStorage.getItem(k) || nuevo;
      localStorage.setItem(k, v);
      return v;
    } catch (e) { sinGuardar.current = nuevo; return nuevo; }
  }, [grupo]);

  // Lee lo guardado. `sirve(id)` descarta fotos de preguntas que ya no existen.
  // Devuelve cuántas recuperó.
  const recuperar = useCallback(async (sirve = () => true) => {
    let guardadas = [];
    try { guardadas = (await fotosLeer(grupo)) || []; } catch (e) { return 0; }
    const out = {};
    let n = 0;
    guardadas.forEach((f) => {
      if (!f?.blob || !sirve(f.id)) { if (f?.localId) fotosBorrar(grupo, f.localId).catch(() => {}); return; }
      (out[f.id] = out[f.id] || []).push(armar(f));
      n += 1;
    });
    if (n) setPhotos(out);
    return n;
  }, [grupo, armar]);

  return { photos, agregar, quitar, quitarTodas, limpiar, recuperar, envioId };
}

export const contarFotos = (photos) => Object.values(photos).reduce((a, l) => a + l.length, 0);

// Foto como texto, para los PDF que no aceptan un enlace.
export const comoDataUrl = (blob) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});
