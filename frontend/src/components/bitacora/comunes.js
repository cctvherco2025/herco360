import React from 'react';
import { toast } from 'sonner';
import api from '@/lib/api';
import useTono from '@/lib/useTono';

// Bitácora de monitoreo ECCP (backend/bitacora.py manda los catálogos en /bitacora/meta).

export const TIPO_COLOR = { cliente: '#00a5df', colaborador: '#16a34a', queja: '#ec9032' };
export const RESULTADO_ESTILO = {
  atendida: ['#16a34a', 'rgba(22,163,74,0.12)'],
  resuelto: ['#16a34a', 'rgba(22,163,74,0.12)'],
  no_atendida: ['#dc2626', 'rgba(220,38,38,0.1)'],
  abierto: ['#ec9032', 'rgba(236,144,50,0.14)'],
  pendiente: ['#ec9032', 'rgba(236,144,50,0.14)'],
  erroneo: ['#64748b', 'rgba(100,116,139,0.14)'],
  insatisfecho: ['#c2410c', 'rgba(194,65,12,0.12)'],
  molesto: ['#dc2626', 'rgba(220,38,38,0.1)'],
};
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const MESES_CORTO = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const mesTexto = (ym) => { const [y, m] = (ym || '').split('-'); return m ? `${MESES[+m - 1]} ${y}` : ym; };
export const fechaCorta = (f) => { const [, m, d] = (f || '').split('-'); return m ? `${+d} ${MESES_CORTO[+m - 1].toLowerCase()}` : f; };
export const nombreSucursal = (meta, id) => meta?.sucursales?.find((s) => s.id === id)?.nombre || id;

export function TipoChip({ tipo, meta }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
      <span className="h-2 w-2 rounded-full shrink-0" style={{ background: TIPO_COLOR[tipo] }} />
      {meta?.tipos?.[tipo] || tipo}
    </span>
  );
}

export function ResultadoChip({ r, meta }) {
  const tono = useTono();
  const [c, bg] = RESULTADO_ESTILO[r.resultado] || ['#64748b', 'rgba(100,116,139,0.14)'];
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap" style={{ color: tono(c), background: bg }}>
      {meta?.resultados?.[r.tipo]?.[r.resultado] || r.resultado}
    </span>
  );
}

export function detalleResultado(r) {
  if (r.minutos_respuesta != null) return r.tipo === 'cliente' ? `Llegó en ${r.minutos_respuesta} min` : `En ${r.minutos_respuesta} min`;
  if (r.resultado === 'no_atendida') return 'Nadie se presentó';
  return '';
}

// Misma redacción que usaban en el Excel; se arma sola y se puede editar.
export function armarDescripcion(f, meta) {
  const lugar = [f.ubicacion && `en ${f.ubicacion}`, f.area && `del área de ${f.area}`].filter(Boolean).join(' ');
  const medio = meta?.medios?.[f.medio] || 'radio';
  const via = f.medio === 'persona' ? 'Se informó en persona' : `Se informó vía ${medio}`;
  const avisado = f.avisado_nombre || '…';
  if (f.tipo === 'queja') {
    const obs = f.observacion || 'un cliente marcó la carita roja';
    return `Mediante monitoreo de cámaras se revisó la queja: ${obs}${lugar ? ` ${lugar}` : ''}.`;
  }
  const obs = f.observacion || (f.tipo === 'cliente' ? 'a un cliente requiriendo asistencia' : '…');
  let txt = `Mediante monitoreo de cámaras se observó ${obs}${lugar ? ` ${lugar}` : ''}. ${via} a ${avisado}`;
  if (f.resultado === 'atendida' || f.resultado === 'resuelto') {
    const quien = f.atendio_nombre && f.atendio_nombre !== f.avisado_nombre ? `; se presentó ${f.atendio_nombre}` : ', quien se presentó';
    const hora = f.hora_llegada ? ` a las ${f.hora_llegada}` : '';
    txt += `${quien}${hora} y ${f.tipo === 'cliente' ? 'brindó la asistencia' : 'resolvió la situación'}.`;
    if (f.tipo === 'cliente' && f.llevo) txt += ` El cliente llevó ${f.llevo}.`;
  } else if (f.resultado === 'no_atendida') {
    txt += ', quien indicó que ya apoyaría. Al pasar los minutos, nadie se presentó.';
  } else {
    txt += '. La situación sigue pendiente.';
  }
  return txt;
}

export async function descargar(url, params, nombre) {
  try {
    const res = await api.get(url, { params, responseType: 'blob' });
    const m = (res.headers['content-disposition'] || '').match(/filename="?([^"]+)"?/);
    const href = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = href; a.download = m ? m[1] : nombre;
    document.body.appendChild(a); a.click(); a.remove();
    window.URL.revokeObjectURL(href);
  } catch (e) { toast.error('No se pudo generar el archivo'); }
}

export function Campo({ label, children, className = '', hint }) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label className="text-sm font-medium">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Selector({ value, onChange, children, className = '', ...rest }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className={`flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${className}`} {...rest}>
      {children}
    </select>
  );
}

export const fmtL = (n) => `L ${Number(n || 0).toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const fmtN = (n) => Number(n || 0).toLocaleString('es-HN');

// Foto protegida (va con el token): la pide como blob y la muestra.
export function FotoApi({ url, className = '', alt = 'Foto', onClick }) {
  const [src, setSrc] = React.useState(null);
  const [fallo, setFallo] = React.useState(false);
  React.useEffect(() => {
    let vivo = true; let obj;
    setSrc(null); setFallo(false);
    api.get(url, { responseType: 'blob' }).then((r) => { if (!vivo) return; obj = URL.createObjectURL(r.data); setSrc(obj); })
      .catch(() => vivo && setFallo(true));
    return () => { vivo = false; if (obj) URL.revokeObjectURL(obj); };
  }, [url]);
  if (fallo) return <div className={`${className} bg-muted grid place-items-center text-xs text-muted-foreground`}>Sin foto</div>;
  if (!src) return <div className={`${className} bg-muted animate-pulse`} />;
  return <img src={src} alt={alt} className={className} onClick={onClick} />;
}

export function Vacio({ texto = 'Sin datos este mes.' }) {
  return <p className="text-sm text-muted-foreground py-8 text-center">{texto}</p>;
}
