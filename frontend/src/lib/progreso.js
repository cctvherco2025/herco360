// Progreso de los archivos que suben y bajan. `api.js` avisa solo por cada
// envío con archivos y cada descarga; ProgresoArchivos lo pinta.
//   { id, tipo: 'subida' | 'bajada' | 'pdf', cargado, total, bloquea }
let lista = [];
let n = 0;
const oyentes = new Set();
const avisar = () => oyentes.forEach((f) => f(lista));

export const progresoActual = () => lista;
export function alCambiarProgreso(f) { oyentes.add(f); return () => oyentes.delete(f); }

export function abrirProgreso(tipo, extra = {}) {
  n += 1;
  lista = [...lista, { id: n, tipo, cargado: 0, total: 0, ...extra }];
  avisar();
  return n;
}
export function moverProgreso(id, cambio) {
  lista = lista.map((p) => (p.id === id ? { ...p, ...(typeof cambio === 'function' ? cambio(p) : cambio) } : p));
  avisar();
}
export function cerrarProgreso(id) {
  if (!lista.some((p) => p.id === id)) return;
  lista = lista.filter((p) => p.id !== id);
  avisar();
}

// PDF armado en el teléfono: el avance son las fotos que va trayendo.
let pdf = null;
export async function enPdf(fn) {
  if (pdf) return fn();
  pdf = abrirProgreso('pdf');
  // deja pintar el aviso: armar el PDF ocupa la pantalla
  await new Promise((r) => setTimeout(r, 60));
  try { return await fn(); } finally { cerrarProgreso(pdf); pdf = null; }
}

const tieneArchivo = (d) => typeof FormData !== 'undefined' && d instanceof FormData && [...d.values()].some((v) => v instanceof Blob);
// Un `blob` que no es foto de la pantalla: Excel, documentos adjuntos, reportes.
const esDescarga = (url) => /excel|\.xlsx|\/export|download|plantilla|template|\/archivo\//i.test(url || '');

export function seguirPeticion(config) {
  if (tieneArchivo(config.data)) {
    if (/\/borrador\//.test(config.url || '')) return; // se guardan solas mientras se llena
    config._prog = abrirProgreso('subida', { bloquea: !!config.bloquea });
    const id = config._prog;
    config.onUploadProgress = (e) => moverProgreso(id, { cargado: e.loaded, total: e.total || 0 });
    return;
  }
  if (config.responseType !== 'blob') return;
  if (pdf && /\/foto\//.test(config.url || '')) {
    config._foto = pdf;
    moverProgreso(pdf, (p) => ({ total: p.total + 1 }));
  } else if (esDescarga(config.url) && !config.silencio) {
    config._prog = abrirProgreso('bajada');
    const id = config._prog;
    config.onDownloadProgress = (e) => moverProgreso(id, { cargado: e.loaded, total: e.total || 0 });
  }
}
export function terminarPeticion(config) {
  if (!config) return;
  if (config._prog) { cerrarProgreso(config._prog); config._prog = null; }
  if (config._foto) { moverProgreso(config._foto, (p) => ({ cargado: p.cargado + 1 })); config._foto = null; }
}
