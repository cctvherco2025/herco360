"""Foto de perfil.

Cada persona cambia o quita la suya; quien gestiona usuarios (admins, y en los
departamentos que no son Retail su jefe) también la de su gente. La foto se
guarda en el almacenamiento (R2) y se sirve sin sesión, como en cualquier app,
porque la muestran etiquetas <img> en toda la página; su enlace lleva un id
imposible de adivinar y solo existe para fotos de perfil. Cada subida crea un
enlace nuevo: los viejos siguen sirviendo (actividades guardadas con la foto de
ese momento) y el navegador puede guardarlas en caché sin miedo.
"""
import logging
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile

import storage
from core import db, get_current_user, new_id, now_iso
from routes_users import _puede_gestionar, avatar_for, es_gestor

logger = logging.getLogger(__name__)
router = APIRouter(prefix='/avatar', tags=['avatar'])

MAX_FOTO = 5 * 1024 * 1024  # el teléfono la achica antes; esto es solo el tope


async def _destino(user, usuario: Optional[str]):
    """A quién se le cambia la foto: a uno mismo o, si puede, a alguien de su gente."""
    if not usuario or usuario == user['id']:
        return user
    target = await db.users.find_one({'id': usuario}, {'_id': 0, 'password_hash': 0})
    if not target:
        raise HTTPException(status_code=404, detail='Usuario no encontrado')
    if not (es_gestor(user) and _puede_gestionar(user, target)):
        raise HTTPException(status_code=403, detail='No puedes cambiar la foto de esta persona')
    return target


def _base(request: Request) -> str:
    proto = request.headers.get('x-forwarded-proto', '').split(',')[0].strip() or request.url.scheme
    host = request.headers.get('x-forwarded-host', '').split(',')[0].strip() or request.headers.get('host') or request.url.netloc
    return f'{proto}://{host}'


@router.post('')
async def subir(request: Request, foto: UploadFile = File(...), usuario: Optional[str] = None,
                user=Depends(get_current_user)):
    target = await _destino(user, usuario)
    contenido = await foto.read()
    if not contenido:
        raise HTTPException(status_code=400, detail='La foto está vacía')
    if len(contenido) > MAX_FOTO:
        raise HTTPException(status_code=400, detail='La foto supera 5 MB')
    ctype = storage.tipo_foto(foto.content_type)
    aid = new_id()
    ext = 'png' if 'png' in ctype else ('webp' if 'webp' in ctype else 'jpg')
    path = f'{storage.APP_NAME}/avatares/{target["id"]}/{aid}.{ext}'
    try:
        await storage.put_object(path, contenido, ctype)
    except Exception as ex:
        logger.error(f'avatar upload failed: {ex}')
        raise HTTPException(status_code=502, detail='No se pudo subir la foto')
    await db.avatares.insert_one({'id': aid, 'user_id': target['id'], 'path': path, 'content_type': ctype,
                                  'subida_por': user['id'], 'created_at': now_iso()})
    url = f'{_base(request)}/api/avatar/{aid}'
    await db.users.update_one({'id': target['id']}, {'$set': {'avatar_url': url}})
    return {'avatar_url': url}


@router.delete('')
async def quitar(usuario: Optional[str] = None, user=Depends(get_current_user)):
    target = await _destino(user, usuario)
    url = avatar_for(target.get('name') or '?')
    await db.users.update_one({'id': target['id']}, {'$set': {'avatar_url': url}})
    return {'avatar_url': url}


@router.get('/{aid}')
async def ver(aid: str):
    doc = await db.avatares.find_one({'id': aid}, {'_id': 0})
    if not doc:
        raise HTTPException(status_code=404, detail='Foto no encontrada')
    try:
        obj = await storage.abrir(doc['path'])
    except Exception as ex:
        logger.error(f'avatar read failed: {ex}')
        raise HTTPException(status_code=404, detail='Foto no encontrada')
    # El enlace cambia con cada foto nueva: se puede guardar en caché un año.
    return obj.respuesta(doc.get('content_type') or obj.ctype,
                         headers={'Cache-Control': 'public, max-age=31536000, immutable'})
