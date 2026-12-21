import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Snowflake } from 'lucide-react';
import Estrellas from '@/components/Estrellas';
import api from '@/lib/api';

/* Decoración de temporada (nieve, saludo y trineo de arranque): sale sola del 1 de diciembre al 6 de enero y el
   super admin la apaga en Configuración › Preferencias. La consulta es
   pública (también se ve al iniciar sesión) y se pide una sola vez. */
let cache = null;
const oyentes = new Set();

// La última respuesta se guarda en el navegador: así la pantalla de arranque
// (que dura un instante) ya sabe si es temporada antes de que conteste el servidor.
const GUARDADA = 'herco_temporada';
const guardada = () => { try { return JSON.parse(localStorage.getItem(GUARDADA)) || null; } catch (e) { return null; } };

export function recargarTemporada() {
  cache = api.get('/temporada').then(({ data }) => {
    try { localStorage.setItem(GUARDADA, JSON.stringify(data)); } catch (e) { /* sin espacio: no importa */ }
    return data;
  }).catch(() => guardada() || { navidad: false });
  cache.then((d) => oyentes.forEach((f) => f(d)));
  return cache;
}

export function useTemporada() {
  const [t, setT] = useState(guardada);
  useEffect(() => {
    if (!cache) recargarTemporada();
    let vivo = true;
    cache.then((d) => { if (vivo) setT(d); });
    oyentes.add(setT);
    return () => { vivo = false; oyentes.delete(setT); };
  }, []);
  return t;
}

// También se revisa la fecha aquí: una respuesta guardada de diciembre no
// debe encender nada el 7 de enero antes de que conteste el servidor.
const enVentana = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
export const useNavidad = () => !!useTemporada()?.navidad && enVentana();

// El año que viene en diciembre; el actual en enero.
export function anioNuevo(d = new Date()) {
  return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
}

const CSS = `
@keyframes herco-nieve { 0% { top:-8%; transform: translateX(0) rotate(0deg); } 100% { top:104%; transform: translateX(var(--deriva)) rotate(200deg); } }
@keyframes herco-titila { 0%,100% { opacity:.35; } 50% { opacity:1; } }
@keyframes herco-estrella { 0%,100% { transform: scale(1); filter: drop-shadow(0 0 1px #f5b301); } 50% { transform: scale(1.12); filter: drop-shadow(0 0 5px #f5b301); } }
.herco-luz { animation: herco-titila 1.6s ease-in-out infinite; }
.herco-estrella { transform-box: fill-box; transform-origin: center; animation: herco-estrella 2s ease-in-out infinite; }
@keyframes herco-ruta { 0% { left:0%; } 85%,100% { left:100%; } }
@keyframes herco-llena { 0% { width:0%; } 85%,100% { width:100%; } }
@keyframes herco-bote { 0%,100% { transform: translate(-50%, 0) rotate(-2deg); } 50% { transform: translate(-50%, -2px) rotate(1deg); } }
.herco-copo { position:absolute; top:-8%; line-height:1; color:#7fcbeb; text-shadow: 0 0 2px #fff, 0 0 6px rgba(0,165,223,.35);
  animation: herco-nieve linear infinite; will-change: top, transform; user-select:none; }
.dark .herco-copo { color:#e8f6fd; text-shadow: 0 0 6px rgba(60,190,246,.6); }
.herco-ruta-trineo { position:absolute; bottom:2px; animation: herco-ruta 2.4s cubic-bezier(.4,.1,.4,1) infinite; }
.herco-ruta-trineo > svg { display:block; transform: translateX(-50%); animation: herco-bote .45s ease-in-out infinite; }
.herco-ruta-llena { animation: herco-llena 2.4s cubic-bezier(.4,.1,.4,1) infinite; }
@media (prefers-reduced-motion: reduce) { .herco-copo { display:none; } .herco-luz, .herco-estrella { animation:none; opacity:1; } .herco-ruta-trineo > svg { animation:none; } }
`;

function Estilos() {
  return <style>{CSS}</style>;
}

// Nieve suave: pocos copos lentos, sin tapar clics. Con `pantalla` cae sobre toda
// la pantalla; sin ella, detrás del contenido del contenedor (`relative isolate`).
export function Nieve({ copos = 28, pantalla = false }) {
  const lista = useMemo(() => Array.from({ length: copos }, (_, i) => {
    const r = (n) => { const x = Math.sin((i + 1) * n) * 10000; return x - Math.floor(x); };
    return {
      left: `${r(12.9898) * 100}%`, size: 10 + r(78.233) * 10, dur: 11 + r(37.719) * 12,
      delay: -r(93.989) * 20, deriva: `${(r(51.31) - 0.5) * 80}px`, op: 0.55 + r(17.17) * 0.4,
    };
  }), [copos]);
  return (
    <div aria-hidden="true" className={`${pantalla ? 'fixed z-[45]' : 'absolute -z-10'} inset-0 overflow-hidden pointer-events-none`} data-testid="navidad-nieve">
      <Estilos />
      {lista.map((c, i) => (
        <span key={i} className="herco-copo" style={{
          left: c.left, fontSize: c.size, opacity: c.op,
          animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s`, '--deriva': c.deriva,
        }}>❄</span>
      ))}
    </div>
  );
}

// Bastón de caramelo rojo y blanco.
export function Caramelo({ espejo = false, className = 'h-[18px] w-[11px]' }) {
  const d = 'M8 19 V7.5 a3.2 3.2 0 0 0 -6.4 0';
  return (
    <svg viewBox="0 0 10 20" className={className} style={espejo ? { transform: 'scaleX(-1)' } : undefined} aria-hidden="true">
      <path d={d} stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d={d} stroke="#dc2626" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="2 2.2" />
      <path d={d} stroke="rgba(0,0,0,.12)" strokeWidth="3.6" fill="none" strokeLinecap="round" style={{ mixBlendMode: 'multiply' }} opacity=".35" />
    </svg>
  );
}

// Arbolito con luces que titilan, estrella y regalos.
export function Arbolito({ className = 'h-[84px] w-[64px]' }) {
  const luces = [
    [32, 22, '#dc2626'], [26, 30, '#f5b301'], [38, 31, '#00a5df'],
    [21, 43, '#00a5df'], [32, 45, '#dc2626'], [43, 42, '#f5b301'],
    [16, 58, '#f5b301'], [27, 60, '#00a5df'], [38, 59, '#dc2626'], [48, 57, '#00a5df'],
  ];
  return (
    <svg viewBox="0 0 64 84" className={className} aria-hidden="true" data-testid="navidad-arbolito">
      <Estilos />
      <rect x="28.5" y="66" width="7" height="8" rx="1" fill="#8a5a33" />
      <path d="M32 12 L46 30 H39 L52 46 H44 L58 64 H6 L20 46 H12 L25 30 H18 Z" fill="#1f7a4d" />
      <path d="M32 12 L46 30 H39 L52 46 H44 L58 64 H32 Z" fill="#17643f" />
      <path d="M22 35 Q33 41 43 33 M15 52 Q32 59 50 50" stroke="#f5b301" strokeWidth="1.3" fill="none" opacity=".85" />
      {luces.map(([x, y, c], i) => (
        <circle key={i} cx={x} cy={y} r="2.3" fill={c} className="herco-luz" style={{ animationDelay: `${(i % 4) * 0.4}s` }} />
      ))}
      <path className="herco-estrella" d="M32 3 L34.3 8.4 L40 8.8 L35.6 12.4 L37 18 L32 15 L27 18 L28.4 12.4 L24 8.8 L29.7 8.4 Z" fill="#f5b301" />
      <rect x="10" y="70" width="14" height="12" rx="1.5" fill="#00a5df" />
      <rect x="16" y="70" width="2.2" height="12" fill="#fff" /><rect x="10" y="75" width="14" height="2.2" fill="#fff" />
      <rect x="40" y="72" width="13" height="10" rx="1.5" fill="#dc2626" />
      <rect x="45.4" y="72" width="2.2" height="10" fill="#f5b301" /><rect x="40" y="76" width="13" height="2.2" fill="#f5b301" />
    </svg>
  );
}

// Gorrito de Santa sentado arriba del avatar (el padre necesita `relative`):
// copa roja con volumen que cae hacia la derecha, ala de piel esponjosa y
// borla de pompón (el estilo del Inicio del teléfono).
export function Gorrito({ className = 'left-1/2 -top-[21px] h-[30px] w-[40px] -translate-x-1/2' }) {
  const id = useId().replace(/:/g, '');
  const piel = [6.5, 10.8, 15.1, 19.4, 23.7, 28, 32.3];
  return (
    <svg viewBox="0 0 40 30" className={`pointer-events-none absolute z-10 ${className}`} aria-hidden="true" data-testid="navidad-gorrito"
      style={{ filter: 'drop-shadow(0 1.5px 1.5px rgba(0,0,0,.22))' }}>
      <defs>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f43f3f" /><stop offset=".55" stopColor="#dc2626" /><stop offset="1" stopColor="#991b1b" />
        </linearGradient>
        <radialGradient id={`${id}b`} cx=".38" cy=".32" r=".75">
          <stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#f8fafc" /><stop offset="1" stopColor="#d9e1ea" />
        </radialGradient>
      </defs>
      {/* copa: sube redonda y la punta cae a la derecha */}
      <path d="M7 22 C6.5 12 13 4.6 21 4.6 C28.4 4.6 33.4 8.8 35.6 15.4 C34 14.4 32.2 14.2 30.8 15 C31.6 17.2 32 19.6 32 22 Z" fill={`url(#${id}r)`} />
      {/* pliegue de la punta y brillo del lado izquierdo */}
      <path d="M30.8 15 C29.4 11.6 26.6 9 23 8.4 C26.8 11 28.6 15.8 28.8 22 L32 22 C32 19.6 31.6 17.2 30.8 15 Z" fill="#7f1d1d" opacity=".38" />
      <path d="M10.5 18.5 C11 12.5 14.5 8.6 19.5 7.6" stroke="#fff" strokeOpacity=".35" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      {/* ala de piel esponjosa */}
      <rect x="4" y="19.6" width="32" height="7.4" rx="3.7" fill={`url(#${id}b)`} />
      {piel.map((x, n) => <circle key={n} cx={x} cy={n % 2 ? 20.5 : 21} r="2.3" fill="#fff" />)}
      <path d="M7 25.6 Q20 27.4 33 25.6" stroke="#cbd5e1" strokeWidth=".9" strokeLinecap="round" fill="none" />
      {/* borla */}
      <circle cx="35.4" cy="16" r="3.9" fill={`url(#${id}b)`} />
      <circle cx="34.2" cy="14.8" r="1.3" fill="#fff" />
    </svg>
  );
}

// Hilera de luces colgando de un cable ondulado, para el borde de arriba de una
// tarjeta (el padre necesita `relative overflow-hidden`).
// Tira de luces: mide el ancho real y pone un foco cada ~40 px para que los
// focos nunca se deformen (antes se estiraban en tarjetas anchas).
export function Luces({ separacion = 40 }) {
  const colores = ['#dc2626', '#f5b301', '#16a34a', '#00a5df'];
  const ref = useRef(null);
  const [ancho, setAncho] = useState(360);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const medir = () => setAncho(Math.max(120, Math.round(el.getBoundingClientRect().width)));
    medir();
    const ro = new ResizeObserver(medir); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const focos = Math.max(4, Math.round(ancho / separacion));
  const paso = ancho / focos;
  const cable = Array.from({ length: focos }, (_, i) => `Q ${paso * i + paso / 2} 9 ${paso * (i + 1)} 3`).join(' ');
  return (
    <svg ref={ref} viewBox={`0 0 ${ancho} 24`} className="pointer-events-none absolute inset-x-0 top-0 h-6 w-full" aria-hidden="true" data-testid="navidad-luces">
      <Estilos />
      <path d={`M 0 3 ${cable}`} stroke="#94a3b8" strokeWidth="1.4" fill="none" />
      {Array.from({ length: focos }, (_, i) => {
        const x = paso * i + paso / 2;
        return (
          <g key={i}>
            <rect x={x - 2} y="6.5" width="4" height="3" rx="0.8" fill="#64748b" />
            <ellipse cx={x} cy="14" rx="3.6" ry="5" fill={colores[i % 4]} className="herco-luz" style={{ animationDelay: `${(i % 4) * 0.4}s` }} />
          </g>
        );
      })}
    </svg>
  );
}

// Pesebre en siluetas (azul HERCO) con la estrella de Belén brillando:
// establo, José con su cayado, María arrodillada, el Niño en el pesebre,
// una ovejita y un burrito. Va en el centro del saludo en computadora.
export function Pesebre({ className = '' }) {
  return (
    <svg viewBox="40 -1 222 116" className={`text-[#1e395e] dark:text-[#9fd6f2] ${className}`} aria-label="Pesebre" role="img" data-testid="navidad-pesebre">
      {/* estrella de Belén */}
      <circle cx="150" cy="11" r="11" fill="#f5b301" opacity="0.25">
        <animate attributeName="r" values="8;13;8" dur="3s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.15;0.35;0.15" dur="3s" repeatCount="indefinite" />
      </circle>
      <path d="M150 1 L152.6 8.4 L160 11 L152.6 13.6 L150 21 L147.4 13.6 L140 11 L147.4 8.4 Z" fill="#f5b301" />
      <path d="M150 21 L150 30" stroke="#f5b301" strokeWidth="1" opacity="0.5" strokeDasharray="2 2" />
      {/* establo */}
      <path d="M104 57 L150 35 L196 57 L196 112 L104 112 Z" fill="currentColor" opacity="0.07" />
      <path d="M88 55 L150 25 L212 55 L205 59 L150 33 L95 59 Z" fill="currentColor" />
      <rect x="101" y="57" width="5" height="55" rx="1.5" fill="currentColor" />
      <rect x="194" y="57" width="5" height="55" rx="1.5" fill="currentColor" />
      {/* José con cayado */}
      <path d="M117 72 Q117 58 124 58 Q131 58 131 72 L135 109 L113 109 Z" fill="currentColor" />
      <circle cx="124.5" cy="65" r="4.6" fill="#f8d9b4" />
      <path d="M120.5 67 Q124.5 72 128.5 67 L128 70 Q124.5 74 121 70 Z" fill="#8a5a3c" />
      <path d="M112 110 L112 57 Q112 50 118 51.5" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* pesebre con paja y el Niño en pañales */}
      <path d="M140 96 L144 89 M146 96 L148 88 M154 96 L153 88 M160 96 L157 89" stroke="#f5b301" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M133 96 L167 96 L162 104 L138 104 Z" fill="currentColor" />
      <path d="M139 104 L134 111 M161 104 L166 111 M136 111 L164 104 M164 111 L136 104" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="152" cy="92.5" rx="9.5" ry="4.2" fill="#f1f5f9" stroke="currentColor" strokeWidth="1.2" />
      <path d="M147 91 Q151 94 155 91 M150 90 Q154 93 158 90.5" stroke="currentColor" strokeWidth="0.7" fill="none" opacity="0.5" />
      <circle cx="142" cy="91.5" r="3.8" fill="#f8d9b4" stroke="currentColor" strokeWidth="1.1" />
      <circle cx="142" cy="91.5" r="7" fill="none" stroke="#f5b301" strokeWidth="1.3" />
      {/* María arrodillada, con manto celeste */}
      <path d="M170 76 Q170 67 177 67 Q184 67 184 76 L188 102 Q190 109 180 109 L165 109 Q162 103 166 95 L170 84 Z" fill="#00a5df" />
      <circle cx="176" cy="75" r="4.6" fill="#f8d9b4" />
      <path d="M170 90 Q164 92 162 97" stroke="#0b84b3" strokeWidth="3" fill="none" strokeLinecap="round" />
      {/* ovejita lanuda */}
      <g fill="#e2e8f0" stroke="currentColor" strokeWidth="1">
        <circle cx="60" cy="99" r="5.5" /><circle cx="68" cy="97" r="6" /><circle cx="76" cy="100" r="5.5" />
        <circle cx="63" cy="105" r="5" /><circle cx="72" cy="105" r="5.2" />
      </g>
      <ellipse cx="53" cy="99" rx="4.6" ry="3.8" fill="currentColor" />
      <path d="M51 96.5 L48 95" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M62 109 L62 113 M73 109 L73 113" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      {/* burrito */}
      <ellipse cx="238" cy="97" rx="17" ry="8.5" fill="currentColor" />
      <path d="M223 95 Q219 88 220 80 L227 79 Q228 87 231 92 Z" fill="currentColor" />
      <ellipse cx="219" cy="82" rx="7.5" ry="4.4" transform="rotate(25 219 82)" fill="currentColor" />
      <path d="M222 77 L221 71 M225 78 L226 72" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="217.5" cy="80.5" r="0.9" fill="#fff" />
      <path d="M228 104 L228 112 M234 105 L234 112 M244 105 L244 112 M250 104 L250 112" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M255 95 Q260 99 258 106" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* suelo */}
      <path d="M36 112 H264" stroke="currentColor" strokeWidth="1.4" opacity="0.25" strokeLinecap="round" />
    </svg>
  );
}

// Saludo de temporada.
export function SaludoNavidad({ className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border border-[#00a5df]/25 bg-[rgba(0,165,223,0.1)] px-3.5 py-1.5 text-sm font-medium text-[#1e395e] dark:text-[#3cbef6] ${className}`}
      data-testid="navidad-saludo">
      <Caramelo /> Felices fiestas · Próspero {anioNuevo()} <Caramelo espejo />
    </span>
  );
}


// Trineo HERCO: azul marino con patín celeste, cargado con un regalo y una caja
// de herramientas (de ferretería). Mira hacia la derecha.
function Trineo() {
  return (
    <svg width="58" height="34" viewBox="0 0 58 34" aria-hidden="true">
      {/* carga: caja de herramientas y regalo */}
      <rect x="9" y="7" width="15" height="10" rx="1.6" fill="#ec9032" />
      <rect x="13" y="4" width="7" height="4" rx="1.5" fill="none" stroke="#1e395e" strokeWidth="1.6" />
      <rect x="9" y="10.5" width="15" height="1.6" fill="#1e395e" opacity=".55" />
      <rect x="25" y="5" width="12" height="12" rx="1.4" fill="#00a5df" />
      <rect x="30" y="5" width="2.2" height="12" fill="#fff" />
      <rect x="25" y="9.9" width="12" height="2.2" fill="#fff" />
      <path d="M31 5 C28 1.5 25.5 2.5 27.3 4.6 M31.2 5 C34 1.5 36.6 2.5 34.8 4.6" stroke="#fff" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      {/* cuerpo del trineo */}
      <path d="M6 16 H41 C45 16 47 13.5 47.5 10.5 L50 10.5 C49.5 17 45.5 22 39 22 H10 C7.5 22 6 19.5 6 16 Z" fill="#1e395e" />
      <rect x="9" y="17.5" width="30" height="1.6" rx=".8" fill="#00a5df" opacity=".8" />
      {/* patín */}
      <path d="M12 22 V27 M36 22 V27" stroke="#1e395e" strokeWidth="2" strokeLinecap="round" />
      <path d="M3 27 H45 C50 27 53 25 54 21.5" stroke="#00a5df" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}

// Pantalla de arranque de temporada: el trineo avanza por la barra y la va
// llenando de celeste; caen copos alrededor del logo.
export function CargaArranqueNavidad() {
  return (
    <div className="relative w-56 pt-9" data-testid="navidad-arranque">
      <Estilos />
      <div className="relative h-1.5 w-full overflow-visible rounded-full bg-muted">
        <div className="herco-ruta-llena absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#1e395e] to-[#00a5df]" />
        <div className="herco-ruta-trineo"><Trineo /></div>
      </div>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-xs font-medium text-[#1e395e]/80 dark:text-[#3cbef6]">
        <Snowflake className="h-3.5 w-3.5 text-[#00a5df]" aria-hidden="true" /> Felices fiestas · Próspero {anioNuevo()}
      </p>
    </div>
  );
}

// Trineo de Santa con dos renos, en silueta blanca (para el cielo de noche).
function TrineoNoche() {
  return (
    <svg viewBox="0 0 132 44" className="h-14 w-auto sm:h-16" aria-hidden="true">
      <g fill="#ffffff">
        {/* renos */}
        {[0, 30].map((dx) => (
          <g key={dx} transform={`translate(${dx} 0)`}>
            <ellipse cx="16" cy="22" rx="9" ry="4.2" />
            <path d="M23 20 Q27 14 29 11 L31.5 12 Q29.5 16 27 21 Z" />
            <ellipse cx="31.5" cy="11.5" rx="3.6" ry="2.4" />
            <path d="M30 9.5 L28 4.5 M28.6 6.5 L26 5.5 M31.5 9.3 L33 4.6 M32.6 6.2 L35 5.2" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            <path d="M10 25 L7 31 M13 25.5 L12 32 M19 25.5 L21 31.5 M22 24.5 L26 29.5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
            <path d="M7.5 21 Q5 19.5 5.5 18" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" fill="none" />
          </g>
        ))}
        <circle cx="61.8" cy="11.5" r="1.3" fill="#ef4444" />
        {/* riendas */}
        <path d="M86 26 Q70 30 52 20 M52 20 Q40 24 22 20" stroke="#fff" strokeWidth="0.8" fill="none" opacity="0.8" />
        {/* trineo con Santa y el saco */}
        <path d="M84 24 L112 24 Q118 24 117 30 L114 33 L86 33 Q82 33 82 29 Z" />
        <path d="M80 37 L118 37 Q124 37 125 32" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
        <path d="M88 33 L87 37 M110 33 L111 37" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="104" cy="19" r="6" opacity="0.9" />
        <circle cx="93" cy="17.5" r="3.2" />
        <path d="M89.5 17 Q93 9 97.5 15 Z" fill="#ef4444" />
        <circle cx="89.3" cy="16.8" r="1.1" />
        <path d="M89 21 L97 21 L98 25 L88 25 Z" />
      </g>
    </svg>
  );
}

// Pantalla de carga en temporada: noche estrellada con luna, el trineo de
// Santa cruzando el cielo y colinas nevadas abajo (mismo estilo del login).
export function CargaNocheNavidad({ logo }) {
  return (
    <div className="relative isolate flex min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-[radial-gradient(120%_90%_at_70%_0%,#2a4f7f_0%,#1e395e_45%,#122640_100%)] px-6" data-testid="navidad-arranque">
      <style>{`
@keyframes herco-vuelo { 0% { left:-38%; } 100% { left:104%; } }
@keyframes herco-arco { 0%,100% { transform: translateY(10px) rotate(-3deg); } 50% { transform: translateY(-10px) rotate(2deg); } }
@keyframes herco-carga { 0% { transform: translateX(-100%); } 100% { transform: translateX(250%); } }
.herco-vuelo { position:absolute; top:0; animation: herco-vuelo 5.5s linear infinite; }
.herco-vuelo > div { animation: herco-arco 2.75s ease-in-out infinite; }
.herco-carga { animation: herco-carga 1.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .herco-vuelo, .herco-vuelo > div, .herco-carga { animation: none; } .herco-vuelo { left: 30%; } }
`}</style>
      <Estrellas cantidad={110} brillantes={7} semilla={5} />
      <Nieve copos={26} />
      {/* luna */}
      <div className="pointer-events-none absolute right-[12%] top-[9%] h-20 w-20 rounded-full bg-[#fdf3c4] shadow-[0_0_60px_18px_rgba(253,243,196,0.35)]" />
      {/* trineo cruzando el cielo */}
      <div className="pointer-events-none absolute inset-x-0 top-[22%] h-16">
        <div className="herco-vuelo"><div><TrineoNoche /></div></div>
      </div>
      <div className="relative flex flex-col items-center gap-5">
        {logo}
        <div className="h-1.5 w-56 overflow-hidden rounded-full bg-white/15">
          <div className="herco-carga h-full w-2/5 rounded-full bg-gradient-to-r from-[#00a5df] to-white" />
        </div>
        <p className="flex items-center gap-1.5 text-sm font-medium text-[#b5d4f4]">
          <Snowflake className="h-4 w-4 text-white" aria-hidden="true" /> Felices fiestas · Próspero {anioNuevo()}
        </p>
      </div>
      {/* colinas nevadas */}
      <svg viewBox="0 0 400 60" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-[16vh] w-full" aria-hidden="true">
        <path d="M0 38 Q60 14 130 32 T260 28 T400 22 L400 60 L0 60 Z" fill="#dbe7f3" opacity="0.55" />
        <path d="M0 48 Q80 26 170 44 T330 40 T400 38 L400 60 L0 60 Z" fill="#f4f8fc" />
      </svg>
    </div>
  );
}
