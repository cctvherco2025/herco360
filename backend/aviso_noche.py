"""Aviso de la noche: «Revisa tus actividades para mañana».

De domingo a jueves a las 8:00 p. m. (hora de Honduras) avisa a cada persona que
tiene actividades al día siguiente, con cuántas son. Quien no tiene nada mañana no
recibe aviso. Cuenta las actividades que creó y en las que participa (menos las que
rechazó), las de varios días y las repeticiones de una serie; no las vacaciones.

Se revisa en cada vuelta del ciclo de recordatorios (reminders.py). El envío del día
se reserva en la base con un _id único, así que sale una sola vez aunque haya dos
servidores o la API se reinicie; si la API estuvo caída a las 8:00, sale en cuanto
vuelva, mientras siga siendo antes de las 10:00 p. m.
"""
import logging
from datetime import timedelta

from pymongo.errors import DuplicateKeyError

from core import db, now_local
from notifications import create_notification
import recurrence as rec

logger = logging.getLogger("aviso_noche")

HORA = 20            # 8:00 p. m.
HORA_LIMITE = 22     # después de las 10:00 p. m. ya no se manda (sería molesto)
# weekday(): lunes=0 … domingo=6 → domingo, lunes, martes, miércoles y jueves
DIAS = {6, 0, 1, 2, 3}


async def personas_con_actividades(dia: str) -> dict:
    """{user_id: cuántas actividades tiene ese día} (YYYY-MM-DD)."""
    filtro = {**rec.filtro_rango(dia, dia), 'is_vacation': {'$ne': True}}
    docs = await db.activities.find(filtro, {'_id': 0}).to_list(5000)
    conteo: dict = {}
    for a in rec.expandir(docs, dia, dia):
        if not (a.get('date') <= dia <= (a.get('end_date') or a.get('date'))):
            continue
        personas = {a.get('created_by')}
        for p in a.get('participants') or []:
            if p.get('status') != 'rejected':
                personas.add(p.get('user_id'))
        personas.discard(None)
        for uid in personas:
            conteo[uid] = conteo.get(uid, 0) + 1
    return conteo


async def revisar() -> None:
    ahora = now_local()
    if ahora.weekday() not in DIAS or not (HORA <= ahora.hour < HORA_LIMITE):
        return
    hoy = ahora.strftime('%Y-%m-%d')
    # reserva atómica del envío de hoy: si ya existe, otro servidor o una vuelta anterior lo mandó
    try:
        await db.avisos_diarios.insert_one({'_id': f'agenda_manana|{hoy}', 'creado': ahora.isoformat()})
    except DuplicateKeyError:
        return
    manana = (ahora + timedelta(days=1)).strftime('%Y-%m-%d')
    conteo = await personas_con_actividades(manana)
    # activos y aprobados: no avisar a cuentas dadas de baja
    activos = {u['id'] for u in await db.users.find(
        {'id': {'$in': list(conteo)}, 'status': 'approved'}, {'_id': 0, 'id': 1}).to_list(5000)}
    # el aviso sirve hasta la mañana siguiente (12 h): luego ya no tiene caso que llegue
    ttl = 12 * 3600
    enviados = 0
    for uid, n in conteo.items():
        if uid not in activos:
            continue
        texto = f"Revisa tus actividades para mañana: tienes {n} {'actividad' if n == 1 else 'actividades'}."
        try:
            await create_notification(uid, 'agenda_manana', texto, related_type='activity', push_ttl=ttl)
            enviados += 1
        except Exception as e:  # pragma: no cover
            logger.warning(f"aviso de la noche falló para {uid}: {e}")
    await db.avisos_diarios.update_one({'_id': f'agenda_manana|{hoy}'}, {'$set': {'enviados': enviados, 'dia': manana}})
    logger.info(f"Aviso de la noche ({hoy}): {enviados} personas con actividades el {manana}")
