"""Un envío se guarda una sola vez.

Los formularios con muchas fotos tardan en subir: si la persona toca «Enviar»
otra vez, o la página se recarga y vuelve a enviar, llegaban dos iguales
(auditoría FLOS del 2026-11-23, dos con 10 s de diferencia). El navegador manda
un `envio_id` que no cambia mientras sea el mismo formulario en curso; aquí se
aparta antes de guardar, y el segundo intento recibe lo que guardó el primero.
Sin `envio_id` (páginas abiertas con la versión anterior) se guarda como antes.
"""
import asyncio
import logging
import re
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from pymongo.errors import DuplicateKeyError

from core import db, serialize_doc

logger = logging.getLogger('envios')

ESPERA_S = 45          # cuánto espera el segundo intento a que termine el primero
VENCE = timedelta(minutes=4)  # apartado sin terminar (el servidor se reinició a medias)
_indice = False


def _ahora():
    return datetime.now(timezone.utc).replace(tzinfo=None)


async def _apartar(clave) -> bool:
    ahora = _ahora()
    try:
        await db.envios.insert_one({'_id': clave, 'listo': False, 'desde': ahora})
        return True
    except DuplicateKeyError:
        r = await db.envios.update_one({'_id': clave, 'listo': False, 'desde': {'$lt': ahora - VENCE}},
                                       {'$set': {'desde': ahora}})
        return r.modified_count == 1


async def una_vez(tipo, payload, user, coleccion, guardar):
    """Corre `guardar()` una vez por envío; devuelve el documento guardado."""
    global _indice
    eid = str(payload.get('envio_id') or '')
    if not re.fullmatch(r'[\w-]{8,64}', eid):
        return await guardar()
    if not _indice:
        await db.envios.create_index('desde', expireAfterSeconds=30 * 24 * 3600)
        _indice = True
    clave = f'{tipo}:{user["id"]}:{eid}'
    limite = asyncio.get_running_loop().time() + ESPERA_S
    while not await _apartar(clave):
        previo = await db.envios.find_one({'_id': clave})
        if previo and previo.get('listo'):
            doc = await coleccion.find_one({'id': previo.get('doc_id')}, {'_id': 0})
            if not doc:
                raise HTTPException(status_code=409, detail='Este formulario ya se había enviado y después se eliminó. Reinícialo para enviar uno nuevo')
            logger.info(f'envío repetido, no se guardó otra vez: {clave}')
            return serialize_doc(doc)
        if asyncio.get_running_loop().time() > limite:
            raise HTTPException(status_code=409, detail='Tu envío anterior todavía se está guardando. Espera un momento y revisa el historial')
        await asyncio.sleep(1)
    try:
        doc = await guardar()
    except BaseException:
        await db.envios.delete_one({'_id': clave})  # falló: se puede intentar de nuevo
        raise
    await db.envios.update_one({'_id': clave}, {'$set': {'listo': True, 'doc_id': doc['id']}})
    return doc
