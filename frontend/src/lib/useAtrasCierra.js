import { useEffect, useRef } from 'react';

let n = 0;

// «Atrás» del teléfono cierra lo que está abierto encima (menú, ventana) sin
// cambiar de pantalla. Al abrir se agrega un paso al historial con la misma
// dirección; si se cierra de otra forma (X, guardar), ese paso se quita.
// Quien navegue desde lo abierto debe hacerlo con replace, para ocupar ese paso.
export default function useAtrasCierra(abierto, cerrar) {
  const ref = useRef(cerrar);
  ref.current = cerrar;
  useEffect(() => {
    if (!abierto) return undefined;
    n += 1;
    const id = `capa-${n}`;
    let puesto = false;
    // un momento después: así no se cruza con otra ventana que se esté cerrando
    const t = setTimeout(() => {
      window.history.pushState({ ...(window.history.state || {}), capa: id }, '');
      puesto = true;
    }, 60);
    const atras = () => {
      if (puesto && window.history.state?.capa !== id) { puesto = false; ref.current(); }
    };
    window.addEventListener('popstate', atras);
    return () => {
      clearTimeout(t);
      window.removeEventListener('popstate', atras);
      if (puesto && window.history.state?.capa === id) window.history.back();
    };
  }, [abierto]);
}
