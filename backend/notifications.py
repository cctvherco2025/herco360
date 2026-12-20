"""Helpers to create notifications and activity-log feed entries."""
import asyncio
import logging

from core import db, new_id, now_iso, RETAIL, filtro_usuarios_depto
import push

logger = logging.getLogger("notifications")

# Keep strong references to fire-and-forget push tasks so they aren't GC'd mid-flight.
_bg_tasks = set()

# Where a push notification should land the user when tapped, by related_type.
_PUSH_URL_BY_TYPE = {
    'activity': '/agenda',
    'reservation': '/sala-de-juntas',
    'vacation': '/vacaciones',
    'user': '/usuarios',
    'promociones': '/formularios/promociones',
    'ticket': '/formularios/tickets',
    'tarea': '/tareas',
    'mant_tarea': '/mantenimiento',
    'mant_plan': '/mantenimiento/planificaciones',
    'formulario': '/mis-formularios',
}


def _fire_push(user_id, title, message, related_type, ttl=None):
    """Schedule a best-effort Web Push for this notification. Never raises."""
    try:
        payload = {
            'title': title or 'HERCO OPS',
            'body': message or '',
            'url': _PUSH_URL_BY_TYPE.get(related_type, '/notificaciones'),
            'icon': '/icon-192-maskable.png',
            'tag': related_type or 'general',
        }
        task = asyncio.create_task(push.send_push_to_user(user_id, payload, ttl=ttl))
        _bg_tasks.add(task)
        task.add_done_callback(_bg_tasks.discard)
    except RuntimeError:
        # No running loop (e.g. called from a sync context) — skip push silently.
        pass
    except Exception as e:  # pragma: no cover
        logger.warning(f"_fire_push failed: {e}")


NOTIFICATION_META = {
    'usuario_pendiente': {'title': 'Nuevo usuario pendiente', 'icon': 'UserPlus', 'color': '#ec9032'},
    'usuario_aprobado': {'title': 'Cuenta aprobada', 'icon': 'UserCheck', 'color': '#16a34a'},
    'actividad_asignada': {'title': 'Nueva actividad asignada', 'icon': 'CalendarPlus', 'color': '#00a5df'},
    'actividad_recordatorio': {'title': 'Recordatorio de actividad', 'icon': 'Clock', 'color': '#00a5df'},
    'agenda_manana': {'title': 'Tu agenda de mañana', 'icon': 'CalendarDays', 'color': '#1e395e'},
    'participacion_rechazada': {'title': 'Participación rechazada', 'icon': 'UserX', 'color': '#dc2626'},
    'sala_reservada': {'title': 'Sala de Juntas reservada', 'icon': 'Bookmark', 'color': '#00a5df'},
    'sala_cancelada': {'title': 'Reserva cancelada', 'icon': 'Ban', 'color': '#8a8b8b'},
    'vacacion_solicitada': {'title': 'Solicitud de vacaciones', 'icon': 'Palmtree', 'color': '#ec9032'},
    'vacacion_aprobada': {'title': 'Solicitud aprobada', 'icon': 'CalendarCheck', 'color': '#16a34a'},
    'vacacion_rechazada': {'title': 'Solicitud rechazada', 'icon': 'CalendarX', 'color': '#dc2626'},
    'promo_publicada': {'title': 'Promociones del mes', 'icon': 'Percent', 'color': '#16a34a'},
    'promo_enviada': {'title': 'Promociones por revisar', 'icon': 'ClipboardCheck', 'color': '#ec9032'},
    'promo_sin_jefe': {'title': 'Tienda sin jefe', 'icon': 'Bell', 'color': '#dc2626'},
    'promo_validada': {'title': 'Promociones validadas', 'icon': 'ClipboardCheck', 'color': '#16a34a'},
    'promo_observaciones': {'title': 'Observaciones en Promociones', 'icon': 'ClipboardCheck', 'color': '#dc2626'},
    'ticket_abierto': {'title': 'Seguimiento por corregir', 'icon': 'ClipboardCheck', 'color': '#dc2626'},
    'ticket_corregido': {'title': 'Seguimiento corregido', 'icon': 'ClipboardCheck', 'color': '#ec9032'},
    'ticket_cerrado': {'title': 'Seguimiento cerrado', 'icon': 'ClipboardCheck', 'color': '#16a34a'},
    'ticket_reabierto': {'title': 'Seguimiento reabierto', 'icon': 'ClipboardCheck', 'color': '#dc2626'},
    'ticket_mensaje': {'title': 'Mensaje en seguimiento', 'icon': 'Bell', 'color': '#00a5df'},
    'tarea_asignada': {'title': 'Nueva tarea asignada', 'icon': 'ClipboardList', 'color': '#00a5df'},
    'tarea_hecha': {'title': 'Tarea por validar', 'icon': 'ClipboardList', 'color': '#ec9032'},
    'tarea_validada': {'title': 'Tarea validada', 'icon': 'ClipboardList', 'color': '#16a34a'},
    'tarea_devuelta': {'title': 'Tarea devuelta', 'icon': 'ClipboardList', 'color': '#dc2626'},
    'tarea_cancelada': {'title': 'Tarea cancelada', 'icon': 'ClipboardList', 'color': '#64748b'},
    'tarea_mensaje': {'title': 'Mensaje en tarea', 'icon': 'Bell', 'color': '#00a5df'},
    'tarea_recordatorio': {'title': 'Tarea por vencer', 'icon': 'Clock', 'color': '#ec9032'},
    'promo_recordatorio': {'title': 'Plazo por vencer', 'icon': 'Clock', 'color': '#ec9032'},
    'promo_vencida': {'title': 'Plazo vencido', 'icon': 'Clock', 'color': '#dc2626'},
    'mant_tarea_asignada': {'title': 'Mantenimiento por hacer', 'icon': 'Wrench', 'color': '#00a5df'},
    'mant_tarea_recordatorio': {'title': 'Mantenimiento por vencer', 'icon': 'Clock', 'color': '#ec9032'},
    'mant_tarea_vencida': {'title': 'Mantenimiento vencido', 'icon': 'Clock', 'color': '#dc2626'},
    'mant_tarea_cancelada': {'title': 'Mantenimiento cancelado', 'icon': 'Wrench', 'color': '#64748b'},
    'mant_tarea_reprogramada': {'title': 'Mantenimiento con nueva fecha', 'icon': 'Clock', 'color': '#00a5df'},
    'mant_falla': {'title': 'Falla en mantenimiento', 'icon': 'AlertTriangle', 'color': '#dc2626'},
    'mant_ciclo_incompleto': {'title': 'Ciclo con tareas incompletas', 'icon': 'Wrench', 'color': '#ec9032'},
    'mant_plan_activado': {'title': 'Planificación activada', 'icon': 'Wrench', 'color': '#16a34a'},
    'mant_plan_finalizado': {'title': 'Planificación terminada', 'icon': 'Wrench', 'color': '#64748b'},
    'form_asignado': {'title': 'Formulario por llenar', 'icon': 'ClipboardList', 'color': '#00a5df'},
    'form_recordatorio': {'title': 'Formulario por vencer', 'icon': 'Clock', 'color': '#ec9032'},
    'form_vencido': {'title': 'Formulario vencido', 'icon': 'Clock', 'color': '#dc2626'},
    'form_por_revisar': {'title': 'Formulario por revisar', 'icon': 'ClipboardCheck', 'color': '#ec9032'},
    'form_devuelto': {'title': 'Formulario devuelto', 'icon': 'ClipboardCheck', 'color': '#dc2626'},
    'form_aprobado': {'title': 'Formulario aprobado', 'icon': 'ClipboardCheck', 'color': '#16a34a'},
    'form_regla': {'title': 'Aviso de formulario', 'icon': 'Bell', 'color': '#00a5df'},
}


async def create_notification(user_id, ntype, message, related_id=None, related_type=None,
                              actor_name=None, actor_avatar=None, push_ttl=None):
    """`push_ttl`: segundos que el servicio push puede guardar el aviso para un
    dispositivo apagado/dormido (None = valor por defecto de push.py)."""
    meta = NOTIFICATION_META.get(ntype, {'title': 'Notificación', 'icon': 'Bell', 'color': '#1e395e'})
    doc = {
        'id': new_id(),
        'user_id': user_id,
        'type': ntype,
        'title': meta['title'],
        'icon': meta['icon'],
        'color': meta['color'],
        'message': message,
        'read': False,
        'related_id': related_id,
        'related_type': related_type,
        'actor_name': actor_name,
        'actor_avatar': actor_avatar,
        'created_at': now_iso(),
    }
    await db.notifications.insert_one(doc)
    _fire_push(user_id, meta['title'], message, related_type, ttl=push_ttl)
    return doc


async def notify_admins(ntype, message, exclude_user_id=None, departamento=RETAIL, **kwargs):
    """A los super admins y a los admins del departamento."""
    admins = await db.users.find({'role': 'admin', 'status': 'approved', '$or': [
        {'super_admin': True}, filtro_usuarios_depto(departamento)]}, {'_id': 0, 'id': 1}).to_list(100)
    for a in admins:
        if a['id'] == exclude_user_id:
            continue
        await create_notification(a['id'], ntype, message, **kwargs)


async def notify_area_managers(area, ntype, message, exclude_user_id=None, departamento=RETAIL, **kwargs):
    """Notify Jefe/Gerente of a given área and the jefe of the departamento
    (nivel jefe_depto: Director comercial, Gerente de Logística…), solo de ese
    departamento."""
    managers = await db.users.find({
        'status': 'approved',
        **filtro_usuarios_depto(departamento),
        '$or': [
            {'area': area, 'nivel': {'$in': ['jefe', 'gerente']}},
            {'nivel': 'jefe_depto'},
        ],
    }, {'_id': 0, 'id': 1}).to_list(100)
    seen = set()
    for m in managers:
        if m['id'] == exclude_user_id or m['id'] in seen:
            continue
        seen.add(m['id'])
        await create_notification(m['id'], ntype, message, **kwargs)


async def log_activity(actor_id, actor_name, actor_avatar, action, target=None, target_type=None, departamento=None):
    """Recent activity feed (cada departamento ve el de su gente). Va al
    departamento de quien lo hizo, o al indicado (p. ej. un admin que edita a
    alguien de Logística: va a Logística)."""
    if not departamento:
        actor = await db.users.find_one({'id': actor_id}, {'_id': 0, 'departamento': 1}) if actor_id else None
        departamento = (actor or {}).get('departamento') or RETAIL
    doc = {
        'departamento': departamento,
        'id': new_id(),
        'actor_id': actor_id,
        'actor_name': actor_name,
        'actor_avatar': actor_avatar,
        'action': action,  # human readable e.g. 'creó una actividad'
        'target': target,
        'target_type': target_type,
        'created_at': now_iso(),
    }
    await db.activity_log.insert_one(doc)
    return doc
