// Borrador con fotos en IndexedDB (localStorage no aguanta blobs ni varios MB).
// Pensado para formularios con muchas fotos: si el teléfono cierra la pestaña
// al abrir la cámara, al volver se recupera lo capturado. Todo falla en
// silencio: sin IndexedDB (modo privado, etc.) el formulario sigue funcionando.
const DB_NAME = 'herco360_drafts';
const STORE = 'kv';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('sin IndexedDB')); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export async function idbGet(key) {
  try { return await run('readonly', (s) => s.get(key)); } catch (e) { return undefined; }
}
export async function idbSet(key, value) {
  try { await run('readwrite', (s) => s.put(value, key)); } catch (e) { /* sin espacio o sin IndexedDB */ }
}
export async function idbDel(key) {
  try { await run('readwrite', (s) => s.delete(key)); } catch (e) { /* nada que borrar */ }
}

// ── Una entrada por foto (`<grupo>/<localId>`): guardar una foto nueva no
// obliga a volver a escribir todas las demás. A diferencia de las de arriba,
// estas sí avisan si fallan, para poder decirle a la persona que no quedó.
const rango = (grupo) => IDBKeyRange.bound(`${grupo}/`, `${grupo}/\uffff`);
export async function fotoGuardar(grupo, foto) {
  await run('readwrite', (s) => s.put(foto, `${grupo}/${foto.localId}`));
  // La copia guardada vive en el disco del teléfono, no en la memoria.
  return run('readonly', (s) => s.get(`${grupo}/${foto.localId}`));
}
export const fotosLeer = (grupo) => run('readonly', (s) => s.getAll(rango(grupo)));
export const fotosBorrar = (grupo, localId) => run('readwrite', (s) => s.delete(localId ? `${grupo}/${localId}` : rango(grupo)));
