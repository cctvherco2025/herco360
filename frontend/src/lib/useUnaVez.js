import { useRef, useCallback } from 'react';

// Mientras una acción corre, los demás toques no hacen nada. `disabled` no
// alcanza: dos toques seguidos entran antes de que el botón se apague.
export function useUnaVez() {
  const ocupado = useRef(false);
  return useCallback(async (fn) => {
    if (ocupado.current) return undefined;
    ocupado.current = true;
    try { return await fn(); } finally { ocupado.current = false; }
  }, []);
}
