"""Decoración de temporada (Navidad): nieve, saludo y trineo en la pantalla de arranque.

Sale sola del 1 de diciembre al 6 de enero. El super admin la puede apagar
(o volver a encender) desde Configuración › Preferencias, sin programar.
La consulta es pública porque también se ve en la pantalla de inicio de sesión.
"""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from core import db, get_current_user, es_super_admin, now_local, now_iso

router = APIRouter(prefix='/temporada', tags=['temporada'])


def en_ventana_navidad(d) -> bool:
    """Del 1 de diciembre al 6 de enero (inclusive)."""
    return d.month == 12 or (d.month == 1 and d.day <= 6)


async def _encendida() -> bool:
    doc = await db.app_config.find_one({'id': 'temporada'}, {'_id': 0, 'navidad': 1})
    return (doc or {}).get('navidad', True)  # por defecto encendida


@router.get('')
async def get_temporada():
    encendida = await _encendida()
    en_fechas = en_ventana_navidad(now_local().date())
    return {'navidad': encendida and en_fechas, 'navidad_encendida': encendida, 'en_fechas': en_fechas,
            'ventana': '1 de diciembre al 6 de enero'}


class TemporadaInput(BaseModel):
    navidad: bool


@router.put('')
async def put_temporada(data: TemporadaInput, user=Depends(get_current_user)):
    if not es_super_admin(user):
        raise HTTPException(status_code=403, detail='Solo el super admin cambia la decoración de temporada')
    await db.app_config.update_one({'id': 'temporada'}, {'$set': {
        'navidad': data.navidad, 'updated_at': now_iso(), 'updated_by': user['name']}}, upsert=True)
    return await get_temporada()
