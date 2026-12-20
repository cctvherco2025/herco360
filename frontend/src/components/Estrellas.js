import React, { useMemo } from 'react';

// Cielo estrellado para las franjas azules: puntos que titilan y unas pocas
// estrellas de cuatro puntas. Posiciones fijas (mismo cielo en cada carga).
function azar(semilla) {
  let s = semilla;
  return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
}

export default function Estrellas({ cantidad = 40, brillantes = 4, semilla = 7 }) {
  const { puntos, grandes } = useMemo(() => {
    const r = azar(semilla);
    const puntos = Array.from({ length: cantidad }, () => ({
      x: r() * 100, y: r() * 100, t: 1 + r() * 1.8, d: r() * 4, dur: 2.5 + r() * 3.5, o: 0.55 + r() * 0.45,
    }));
    const grandes = Array.from({ length: brillantes }, () => ({
      x: 8 + r() * 84, y: 10 + r() * 80, t: 9 + r() * 5, d: r() * 4, dur: 3 + r() * 3,
    }));
    return { puntos, grandes };
  }, [cantidad, brillantes, semilla]);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {puntos.map((p, i) => (
        <span key={i} className="estrella absolute rounded-full bg-white"
          style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.t, height: p.t, '--o': p.o, animationDelay: `${p.d}s`, animationDuration: `${p.dur}s` }} />
      ))}
      {grandes.map((g, i) => (
        <svg key={`g${i}`} viewBox="0 0 10 10" className="estrella absolute text-white"
          style={{ left: `${g.x}%`, top: `${g.y}%`, width: g.t, height: g.t, '--o': 0.95, animationDelay: `${g.d}s`, animationDuration: `${g.dur}s`, filter: 'drop-shadow(0 0 3px rgba(255,255,255,.8))' }}>
          <path d="M5 0 L5.9 4.1 L10 5 L5.9 5.9 L5 10 L4.1 5.9 L0 5 L4.1 4.1 Z" fill="currentColor" />
        </svg>
      ))}
    </div>
  );
}
