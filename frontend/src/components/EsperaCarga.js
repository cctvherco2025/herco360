import React, { useEffect, useState } from 'react';
import { peticionesEnCurso, alCambiarPeticiones } from '@/lib/api';

// Al entrar a una pantalla: la monta oculta (para que pida sus datos), muestra
// un esqueleto y la enseña completa cuando terminan sus consultas al servidor
// (3.5 s como máximo). Así no aparecen cosas «sobre la marcha».
export function EsqueletoPantalla() {
  const b = 'animate-pulse rounded-lg bg-muted';
  const tarjeta = 'rounded-[18px] border bg-card shadow-card';
  return (
    <div className="space-y-5 pt-1" data-testid="pantalla-esqueleto" aria-busy="true" aria-label="Cargando">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2.5"><div className={`${b} h-7 w-48`} /><div className={`${b} h-3.5 w-72 max-w-[70vw]`} /></div>
        <div className={`${b} h-10 w-36 rounded-xl`} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className={`${tarjeta} p-4`}><div className={`${b} h-3 w-24`} /><div className={`${b} mt-3 h-7 w-16`} /></div>)}
      </div>
      <div className={`${tarjeta} space-y-3 p-4`}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex items-center gap-3">
            <div className={`${b} h-10 w-10 shrink-0 rounded-xl`} />
            <div className="flex-1 space-y-2"><div className={`${b} h-3.5`} style={{ width: `${70 - i * 8}%` }} /><div className={`${b} h-3 w-1/4`} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

// pantallas ya mostradas en esta sesión: al volver no se repite el esqueleto
const vistas = new Set((() => { try { return JSON.parse(sessionStorage.getItem('herco_pantallas_vistas')) || []; } catch (err) { return []; } })());

export default function EsperaCarga({ children, clave }) {
  const [listo, setListo] = useState(() => vistas.has(clave));
  useEffect(() => {
    if (vistas.has(clave)) return undefined;
    let vivo = true;
    const t0 = Date.now();
    let espera;
    const revisar = () => {
      if (!vivo) return;
      clearTimeout(espera);
      // un respiro corto: si una consulta dispara otra enseguida, se espera también
      espera = setTimeout(() => { if (vivo && peticionesEnCurso() === 0 && Date.now() - t0 >= 150) setListo(true); }, 80);
    };
    const quitar = alCambiarPeticiones(revisar);
    const primera = setTimeout(revisar, 120);
    const tope = setTimeout(() => { if (vivo) setListo(true); }, 3500);
    return () => { vivo = false; quitar(); clearTimeout(primera); clearTimeout(tope); clearTimeout(espera); };
  }, [clave]);
  useEffect(() => {
    if (!listo || vistas.has(clave)) return;
    vistas.add(clave);
    try { sessionStorage.setItem('herco_pantallas_vistas', JSON.stringify([...vistas])); } catch (err) { /* sin espacio */ }
  }, [listo, clave]);
  return (
    <div className="relative">
      {!listo && <EsqueletoPantalla />}
      <div className={listo ? 'herco-aparecer' : 'invisible absolute inset-x-0 top-0'} aria-hidden={!listo || undefined}>{children}</div>
    </div>
  );
}
