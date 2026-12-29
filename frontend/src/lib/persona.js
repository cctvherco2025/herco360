import { useEffect, useState } from 'react';

// Ventanas de «persona» que se abren desde cualquier pantalla (viven una sola
// vez en AppLayout): ver la foto y el perfil de alguien, y cambiar una foto.
function canal() {
  let oyente = null;
  return {
    abrir: (datos) => oyente?.(datos),
    useCanal: () => {
      const [datos, setDatos] = useState(null);
      useEffect(() => { oyente = setDatos; return () => { if (oyente === setDatos) oyente = null; }; }, []);
      return [datos, setDatos];
    },
  };
}

const ver = canal();
const foto = canal();

// persona: { id, name, avatar_url, position, area }. `desde` es el elemento
// tocado: la foto crece desde ahí. `vista`: 'foto' (por defecto) o 'perfil'.
export const abrirPersona = (persona, { desde, vista = 'foto' } = {}) => {
  if (!persona?.id) return;
  const r = desde?.getBoundingClientRect?.();
  ver.abrir({ persona, vista, origen: r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, ancho: r.width } : null });
};
export const usePersonaAbierta = ver.useCanal;

// { persona, propia, onCambio(url) }
export const abrirEditarFoto = foto.abrir;
export const useEditarFoto = foto.useCanal;

// Se creó una actividad desde el perfil de alguien: Inicio y Agenda recargan.
const EVENTO = 'herco:actividad-guardada';
export const avisarActividad = () => window.dispatchEvent(new Event(EVENTO));
export function useActividadGuardada(recargar) {
  useEffect(() => {
    window.addEventListener(EVENTO, recargar);
    return () => window.removeEventListener(EVENTO, recargar);
  }, [recargar]);
}

// ¿Tiene foto propia? Sin foto el avatar es el de las iniciales (ui-avatars).
export const tieneFoto = (url) => !!url && !url.includes('ui-avatars.com');
export const iniciales = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
