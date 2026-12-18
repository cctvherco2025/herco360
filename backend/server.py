from fastapi import FastAPI, APIRouter, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import asyncio
import os
import logging
from pathlib import Path

from core import client, require_admin, new_id
from seed import (seed_if_needed, migrate_activity_colors, seed_inventory, bootstrap_admins,
                  migrate_room_info, migrate_activity_reminders, migrate_activity_ranges)
import routes_auth, routes_users, routes_activities, routes_rooms, routes_notifications, routes_dashboard, routes_inventory, routes_reports, routes_public, routes_vacations, routes_push, routes_cams, routes_formulario, routes_rutina, routes_formularios_custom, routes_diagnostico, routes_groups, routes_guardias, routes_recorridos, routes_etiquetas, routes_activos, mantenimiento, mantenimiento_reportes
import promo_tareas
import temporada
import avatares
import organizacion
import permisos
import acceso
import tickets
import storage
import reminders
import tareas
import planogramas
import bitacora
import eccp
import formularios_asignaciones
import formularios_resultados
import formularios_v2
import push

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# El mapa de la API (/docs, /redoc, /openapi.json) no se publica: le muestra a
# cualquiera todas las rutas. Para verlo en la copia local: MOSTRAR_DOCS=1.
_docs = os.environ.get('MOSTRAR_DOCS', '').strip() == '1'
app = FastAPI(title='HERCO OPS API', docs_url='/docs' if _docs else None,
              redoc_url='/redoc' if _docs else None, openapi_url='/openapi.json' if _docs else None)

api_router = APIRouter(prefix='/api')


@api_router.get('/')
async def root():
    return {'message': 'HERCO OPS API', 'status': 'ok'}


@api_router.get('/admin/storage-health')
async def storage_health(user=Depends(require_admin)):
    """Round-trip real contra el almacenamiento de objetos (subir, leer, borrar).
    Sirve para verificar que las fotos de formularios/reportes van a funcionar.
    Si 'provider' es 'emergent' en producción, faltan las variables R2_* en
    Render (R2 es el backend de producción; 'emergent' es solo para el preview)."""
    prov = storage.provider()
    key = f'{storage.APP_NAME}/_healthcheck/{new_id()}.txt'
    payload = b'herco360 storage healthcheck'
    result = {'provider': prov, 'ok': False, 'detail': None}
    try:
        await storage.put_object(key, payload, 'text/plain')
        data, _ctype = await storage.get_object(key)
        result['ok'] = data == payload
        result['detail'] = 'ok' if result['ok'] else 'lectura no coincide con lo escrito'
        try:
            if prov == 'r2':
                await asyncio.to_thread(
                    storage._get_s3().delete_object, Bucket=storage.R2_BUCKET, Key=key)
        except Exception:
            pass
    except Exception as ex:
        result['detail'] = f'{type(ex).__name__}: {ex}'
    return result


# Mount feature routers under /api
api_router.include_router(routes_auth.router)
api_router.include_router(routes_users.router)
api_router.include_router(routes_activities.router)
api_router.include_router(routes_rooms.router)
api_router.include_router(routes_rooms.res_router)
api_router.include_router(routes_notifications.router)
api_router.include_router(routes_dashboard.router)
api_router.include_router(routes_inventory.router)
api_router.include_router(routes_reports.router)
api_router.include_router(routes_public.router)
api_router.include_router(routes_vacations.router)
api_router.include_router(routes_push.router)
api_router.include_router(routes_cams.router)
api_router.include_router(routes_formulario.router)
api_router.include_router(routes_rutina.router)
api_router.include_router(routes_guardias.router)
api_router.include_router(routes_recorridos.router)
api_router.include_router(routes_etiquetas.router)
api_router.include_router(routes_activos.router)
api_router.include_router(mantenimiento.router)
api_router.include_router(mantenimiento_reportes.router)
api_router.include_router(organizacion.router)
api_router.include_router(permisos.router)
api_router.include_router(acceso.router)
api_router.include_router(routes_formularios_custom.router)
api_router.include_router(formularios_asignaciones.router)  # antes de formularios_v2: /mis no es un /{fid}
api_router.include_router(formularios_resultados.router)  # lo mismo con /supervision
api_router.include_router(formularios_v2.router)
api_router.include_router(routes_diagnostico.router)
api_router.include_router(routes_groups.router)
api_router.include_router(promo_tareas.router)
api_router.include_router(tickets.router)
api_router.include_router(tareas.router)
api_router.include_router(planogramas.router)
api_router.include_router(bitacora.router)
api_router.include_router(eccp.router)
api_router.include_router(temporada.router)
api_router.include_router(avatares.router)

app.include_router(api_router)

_cors_origins = [o.strip() for o in os.environ.get('CORS_ORIGINS', '*').split(',') if o.strip()]
_allow_all = ('*' in _cors_origins) or (not _cors_origins)
app.add_middleware(
    CORSMiddleware,
    # A wildcard origin cannot be combined with credentials per the CORS spec.
    # The app authenticates with Bearer tokens (no cookies), so disabling
    # credentials when allowing all origins is safe and avoids browser blocks.
    allow_origins=['*'] if _allow_all else _cors_origins,
    allow_credentials=not _allow_all,
    allow_methods=['*'],
    allow_headers=['*'],
    max_age=86400,  # el navegador guarda 24 h la consulta previa (la web y la API van en dominios distintos)
)

logging.basicConfig(level=logging.INFO,
                    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ── Memoria (Render reinició el backend por pasar 512 MB, 2026-12-09) ──────
# Las fotos se bajan de R2 en hilos; en Linux cada hilo puede abrir su propia
# "arena" de memoria que no se devuelve al sistema y la memoria del proceso
# solo sube. Con 2 arenas se reutiliza. Solo aplica en Linux (Render).
def _limitar_arenas():
    try:
        import ctypes
        ctypes.CDLL('libc.so.6').mallopt(-8, 2)  # M_ARENA_MAX = 2
    except Exception:
        pass


_limitar_arenas()


def _memoria_mb():
    """Memoria usada por el proceso (MB) en Linux; None en otros sistemas."""
    try:
        with open('/proc/self/status') as f:
            for linea in f:
                if linea.startswith('VmRSS:'):
                    return int(linea.split()[1]) // 1024
    except Exception:
        return None


async def memoria_log():
    """Anota la memoria cada 10 minutos en el log de Render, para ver si crece."""
    while True:
        mb = _memoria_mb()
        if mb is None:
            return
        logger.info(f'memoria: {mb} MB')
        await asyncio.sleep(600)


@app.on_event('startup')
async def startup():
    try:
        await seed_if_needed()
        await migrate_activity_colors()
        await seed_inventory()
        await bootstrap_admins()
        await migrate_room_info()
        await migrate_activity_reminders()
        await migrate_activity_ranges()
        await routes_activos.ensure_indexes()
        await routes_activos.ensure_defaults()
        await mantenimiento.ensure_indexes()
        await bitacora.asegurar_indices()
        await eccp.asegurar_indices()
        import promo_revisores
        await promo_revisores.cargar(forzar=True)  # revisores por categoría de Promociones, en memoria
    except Exception as e:
        logger.error(f'Seed error: {e}')
    try:
        # estructura de la organización (departamentos, áreas, cargos) y
        # ubicación de cada usuario en ella; idempotente
        await organizacion.ensure_indexes()
        await formularios_v2.ensure_indexes()
        await formularios_asignaciones.ensure_indexes()
        await organizacion.asegurar()
        await permisos.asegurar()  # perfiles iniciales y permisos de cada usuario
    except Exception as e:
        logger.error(f'Seed error: {e}')
    try:
        await storage.init_storage()
        logger.info('Object storage initialized')
    except Exception as e:
        logger.error(f'Storage init failed: {e}')
    app.state.memoria_log = asyncio.get_running_loop().create_task(memoria_log())  # guardada: que no se pierda
    # Tareas de fondo (recordatorios de agenda, avisos de mantenimiento y de
    # formularios): solo en UN servidor a la vez. Mientras convivan dos (Render y
    # el VPS durante la mudanza), al que no le toca se le pone TAREAS_FONDO=0.
    if os.environ.get('TAREAS_FONDO', '1').strip().lower() in ('0', 'no', 'false', 'off'):
        logger.info('Tareas de fondo apagadas en este servidor (TAREAS_FONDO=0)')
    else:
        try:
            reminders.start()
        except Exception as e:
            logger.error(f'Reminder loop failed to start: {e}')
    logger.info(f'Web Push configured: {push.is_configured()} '
                f'(public key {"set" if push.VAPID_PUBLIC_KEY else "MISSING"}, '
                f'private key {"set" if push.VAPID_PRIVATE_KEY else "MISSING"})')


@app.on_event('shutdown')
async def shutdown_db_client():
    await reminders.stop()
    client.close()
