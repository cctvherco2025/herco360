"""Bitácora de monitoreo ECCP (fase 1 de los reportes ECCP).

Lo que antes se anotaba en el Excel de monitoreo: asistencias a clientes,
asistencias a colaboradores (hallazgos en tienda) y quejas. Cada registro
guarda quién fue avisado, por qué medio y cómo terminó; de aquí salen solos los
tableros de Asistencia de cliente (R3), Asistencia al colaborador (R4) y No
asistencia (R9) del módulo de Reportes.

Acceso (todo desde Jerarquía y permisos):
- `reportes`            ver la bitácora y los tableros de su tienda
- `reportes.todas`      ver todas las tiendas
- `reportes.bitacora`   registrar, editar y borrar sus propios registros
"""
import io
import re
from collections import Counter, defaultdict
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from core import (db, require_reports_access, serialize_doc, new_id, now_iso, today_local_str,
                  puede_modulo)
from models import SUCURSALES

router = APIRouter(prefix='/bitacora', tags=['bitacora'])

NOMBRE_SUCURSAL = {'H1': 'Herco Max', 'H2': 'Herco Centro', 'H4': 'Herco SL', 'H5': 'Herco Ya', 'H6': 'Herco Juticalpa'}
AREAS = ['Herramienta', 'Ferretería', 'Hogar', 'Fontanería', 'Electricidad', 'Pinturas', 'Iluminación',
         'Revestimiento', 'Caja', 'Entrega', 'Mostrador', 'SAC', 'Parqueo', 'Tras tienda', 'Bodega', 'Taller', 'Otra']
TIPOS = {'cliente': 'Asistencia a cliente', 'colaborador': 'Asistencia a colaborador', 'queja': 'Queja'}
MEDIOS = {'radio': 'radio', 'telefono': 'teléfono', 'altavoz': 'altavoz', 'persona': 'en persona'}
RESULTADOS = {
    'cliente': {'atendida': 'Atendida', 'no_atendida': 'No atendida'},
    'colaborador': {'resuelto': 'Resuelto', 'abierto': 'Abierto', 'no_atendida': 'No atendida'},
    'queja': {'pendiente': 'Por investigar', 'erroneo': 'Erróneo', 'insatisfecho': 'Insatisfecho', 'molesto': 'Molesto'},
}
HORA = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')
FECHA = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def ve_todas(user) -> bool:
    return user.get('role') == 'admin' or puede_modulo(user, 'reportes.todas')


def registra(user) -> bool:
    return user.get('role') == 'admin' or puede_modulo(user, 'reportes.bitacora')


def _alcance(user, sucursal: Optional[str]) -> dict:
    """Qué tiendas puede ver: todas, o solo la de su perfil."""
    if ve_todas(user):
        return {'sucursal': sucursal} if sucursal else {}
    propia = (user.get('sucursal') or '').strip()
    if sucursal and sucursal != propia:
        raise HTTPException(status_code=403, detail='Solo puedes ver los registros de tu tienda')
    return {'sucursal': propia or '__ninguna__'}


def _minutos(desde: str, hasta: str) -> Optional[int]:
    if not (desde and hasta and HORA.match(desde) and HORA.match(hasta)):
        return None
    a = int(desde[:2]) * 60 + int(desde[3:])
    b = int(hasta[:2]) * 60 + int(hasta[3:])
    return b - a if b >= a else None


class RegistroInput(BaseModel):
    tipo: str
    fecha: str
    hora: str
    sucursal: str
    area: str
    ubicacion: Optional[str] = ''
    observacion: Optional[str] = ''
    avisado_id: Optional[str] = ''
    avisado_nombre: Optional[str] = ''
    medio: Optional[str] = 'radio'
    resultado: str
    atendio_id: Optional[str] = ''
    atendio_nombre: Optional[str] = ''
    hora_llegada: Optional[str] = ''
    llevo: Optional[str] = ''
    descripcion: str


def _limpiar(d: RegistroInput) -> dict:
    s = lambda v: (v or '').strip()
    if d.tipo not in TIPOS:
        raise HTTPException(status_code=400, detail='Tipo de registro inválido')
    if not FECHA.match(d.fecha or ''):
        raise HTTPException(status_code=400, detail='Elige la fecha')
    if d.fecha > today_local_str():
        raise HTTPException(status_code=400, detail='La fecha no puede ser futura')
    if not HORA.match(d.hora or '') and not (d.tipo == 'queja' and not d.hora):
        raise HTTPException(status_code=400, detail='Elige la hora')
    if d.sucursal not in SUCURSALES:
        raise HTTPException(status_code=400, detail='Sucursal inválida')
    if d.area not in AREAS:
        raise HTTPException(status_code=400, detail='Área inválida')
    if d.resultado not in RESULTADOS[d.tipo]:
        raise HTTPException(status_code=400, detail='Elige el resultado')
    if d.tipo != 'queja' and d.medio not in MEDIOS:
        raise HTTPException(status_code=400, detail='Medio de aviso inválido')
    if d.tipo != 'queja' and not s(d.avisado_nombre):
        raise HTTPException(status_code=400, detail='Indica a quién se avisó')
    if not s(d.descripcion):
        raise HTTPException(status_code=400, detail='Falta la descripción')
    llegada = s(d.hora_llegada) if d.resultado in ('atendida', 'resuelto') else ''
    if llegada and not HORA.match(llegada):
        raise HTTPException(status_code=400, detail='Hora de llegada inválida')
    minutos = _minutos(d.hora, llegada)
    if llegada and minutos is None:
        raise HTTPException(status_code=400, detail='La hora de llegada no puede ser antes del aviso')
    atendio = s(d.atendio_nombre) if d.resultado in ('atendida', 'resuelto') else ''
    return {
        'tipo': d.tipo, 'fecha': d.fecha, 'mes': d.fecha[:7], 'hora': d.hora,
        'sucursal': d.sucursal, 'area': d.area, 'ubicacion': s(d.ubicacion)[:120],
        'observacion': s(d.observacion)[:300],
        'avisado_id': s(d.avisado_id) if d.tipo != 'queja' else '',
        'avisado_nombre': s(d.avisado_nombre)[:120] if d.tipo != 'queja' else '',
        'medio': d.medio if d.tipo != 'queja' else '',
        'resultado': d.resultado,
        'atendio_id': s(d.atendio_id) if atendio else '',
        'atendio_nombre': atendio[:120],
        'hora_llegada': llegada, 'minutos_respuesta': minutos,
        'llevo': s(d.llevo)[:200] if d.tipo == 'cliente' else '',
        'descripcion': s(d.descripcion)[:2000],
    }


@router.get('/meta')
async def meta(user=Depends(require_reports_access)):
    return {
        'sucursales': [{'id': s, 'nombre': NOMBRE_SUCURSAL.get(s, s)} for s in SUCURSALES],
        'areas': AREAS, 'tipos': TIPOS, 'medios': MEDIOS, 'resultados': RESULTADOS,
        'puede_registrar': registra(user), 've_todas': ve_todas(user),
        'mi_sucursal': user.get('sucursal') or '', 'hoy': today_local_str(),
    }


@router.get('/colaboradores')
async def colaboradores(sucursal: str, user=Depends(require_reports_access)):
    """Gente de la tienda para «colaborador avisado» (una sola forma de escribir cada nombre)."""
    _alcance(user, sucursal)
    gente = await db.users.find({'sucursal': sucursal, 'status': {'$ne': 'rejected'}, 'is_deleted': {'$ne': True}},
                                {'_id': 0, 'id': 1, 'name': 1, 'position': 1, 'area': 1}).sort('name', 1).to_list(1000)
    return [{'id': u['id'], 'nombre': u.get('name', ''), 'cargo': u.get('position') or '', 'area': u.get('area') or ''}
            for u in gente]


def _filtro(user, tipo, sucursal, area, resultado, desde, hasta, q) -> dict:
    f = {'is_deleted': False, **_alcance(user, sucursal)}
    if tipo:
        f['tipo'] = tipo
    if area:
        f['area'] = area
    if resultado:
        f['resultado'] = resultado
    if desde or hasta:
        f['fecha'] = {**({'$gte': desde} if desde else {}), **({'$lte': hasta} if hasta else {})}
    if q and q.strip():
        rx = {'$regex': re.escape(q.strip()), '$options': 'i'}
        f['$or'] = [{'descripcion': rx}, {'avisado_nombre': rx}, {'atendio_nombre': rx}, {'ubicacion': rx}]
    return f


@router.get('')
async def listar(tipo: str = None, sucursal: str = None, area: str = None, resultado: str = None,
                 desde: str = None, hasta: str = None, q: str = None, user=Depends(require_reports_access)):
    f = _filtro(user, tipo, sucursal, area, resultado, desde, hasta, q)
    items = await db.bitacora.find(f, {'_id': 0}).sort([('fecha', -1), ('hora', -1)]).limit(1000).to_list(1000)
    sin_tipo = {k: v for k, v in f.items() if k != 'tipo'}
    conteo = {t: 0 for t in TIPOS}
    async for r in db.bitacora.aggregate([{'$match': sin_tipo}, {'$group': {'_id': '$tipo', 'n': {'$sum': 1}}}]):
        conteo[r['_id']] = r['n']
    yo = user['id']
    for it in items:
        it['puede_editar'] = registra(user) and (it.get('creado_por') == yo or user.get('role') == 'admin' or bool(it.get('conteo_id')))
    return serialize_doc({'items': items, 'conteo': conteo, 'total': sum(conteo.values())})


def _exigir_registro(user):
    if not registra(user):
        raise HTTPException(status_code=403, detail='No tienes permiso para registrar en la bitácora')


@router.post('')
async def crear(data: RegistroInput, user=Depends(require_reports_access)):
    _exigir_registro(user)
    campos = _limpiar(data)
    _alcance(user, campos['sucursal'])
    doc = {'id': new_id(), **campos, 'creado_por': user['id'], 'creado_por_nombre': user['name'],
           'created_at': now_iso(), 'is_deleted': False}
    await db.bitacora.insert_one(doc)
    doc.pop('_id', None)
    return serialize_doc(doc)


async def _propio(rid, user, borrar=False):
    _exigir_registro(user)
    r = await db.bitacora.find_one({'id': rid, 'is_deleted': False}, {'_id': 0})
    if not r:
        raise HTTPException(status_code=404, detail='Registro no encontrado')
    if r.get('conteo_id'):
        # quejas de caritas: las investiga cualquiera que registra; se quitan bajando el conteo
        if borrar:
            raise HTTPException(status_code=400, detail='Esta queja viene del conteo de caritas: para quitarla baja el número de caritas tristes')
        return r
    if r.get('creado_por') != user['id'] and user.get('role') != 'admin':
        raise HTTPException(status_code=403, detail='Solo quien lo registró puede cambiarlo')
    return r


@router.put('/{rid}')
async def editar(rid: str, data: RegistroInput, user=Depends(require_reports_access)):
    viejo = await _propio(rid, user)
    campos = _limpiar(data)
    _alcance(user, campos['sucursal'])
    if viejo.get('conteo_id') and (campos['tipo'], campos['sucursal'], campos['fecha']) != ('queja', viejo['sucursal'], viejo['fecha']):
        raise HTTPException(status_code=400, detail='Una queja de caritas no puede cambiar de tipo, sucursal ni día')
    await db.bitacora.update_one({'id': rid}, {'$set': {**campos, 'updated_at': now_iso(), 'updated_by': user['name']}})
    return serialize_doc(await db.bitacora.find_one({'id': rid}, {'_id': 0}))


@router.delete('/{rid}')
async def borrar(rid: str, user=Depends(require_reports_access)):
    await _propio(rid, user, borrar=True)
    await db.bitacora.update_one({'id': rid}, {'$set': {'is_deleted': True, 'deleted_at': now_iso(),
                                                         'deleted_by': user['name']}})
    return {'message': 'Registro eliminado'}


@router.get('/mi-turno')
async def mi_turno(user=Depends(require_reports_access)):
    """Lo de hoy de quien registra (panel lateral del formulario)."""
    hoy = today_local_str()
    regs = await db.bitacora.find({'is_deleted': False, 'fecha': hoy, 'creado_por': user['id']},
                                  {'_id': 0}).sort('hora', -1).to_list(500)
    mins = [r['minutos_respuesta'] for r in regs if r.get('minutos_respuesta') is not None]
    return serialize_doc({
        'registros': len(regs),
        'sin_atender': sum(1 for r in regs if r['resultado'] == 'no_atendida'),
        'abiertos': sum(1 for r in regs if r['resultado'] in ('abierto', 'pendiente')),
        'respuesta_prom': round(sum(mins) / len(mins)) if mins else None,
        'ultimos': regs[:5],
    })


def _top(cont: Counter, n=12):
    return [{'nombre': k, 'n': v} for k, v in cont.most_common(n)]


@router.get('/tablero')
async def tablero(reporte: str, mes: str, sucursal: str = None, area: str = None,
                  user=Depends(require_reports_access)):
    """Datos de un tablero: `cliente` (R3), `colaborador` (R4) o `no_asistencia` (R9)."""
    if reporte not in ('cliente', 'colaborador', 'no_asistencia'):
        raise HTTPException(status_code=400, detail='Reporte inválido')
    if not re.match(r'^\d{4}-\d{2}$', mes or ''):
        raise HTTPException(status_code=400, detail='Elige el mes')
    base = {'is_deleted': False, **_alcance(user, sucursal)}
    if area:
        base['area'] = area
    if reporte == 'no_asistencia':
        base['tipo'] = {'$in': ['cliente', 'colaborador']}
        base['resultado'] = 'no_atendida'
    else:
        base['tipo'] = reporte

    regs = await db.bitacora.find({**base, 'mes': mes}, {'_id': 0}).sort([('fecha', 1), ('hora', 1)]).to_list(20000)
    anio = mes[:4]
    hist = Counter()
    async for r in db.bitacora.aggregate([{'$match': {**base, 'mes': {'$gte': f'{anio}-01', '$lte': f'{anio}-12'}}},
                                          {'$group': {'_id': '$mes', 'n': {'$sum': 1}}}]):
        hist[r['_id']] = r['n']
    y, m = int(mes[:4]), int(mes[5:])
    anterior = f'{y - 1}-12' if m == 1 else f'{y}-{m - 1:02d}'
    previo = hist.get(anterior) if anterior.startswith(anio) else await db.bitacora.count_documents({**base, 'mes': anterior})

    mins = [r['minutos_respuesta'] for r in regs if r.get('minutos_respuesta') is not None]
    por_colab = Counter(r.get('avisado_nombre') or '—' for r in regs)
    return serialize_doc({
        'total': len(regs),
        'mes_anterior': previo or 0,
        'atendidas': sum(1 for r in regs if r['resultado'] in ('atendida', 'resuelto')),
        'no_atendidas': sum(1 for r in regs if r['resultado'] == 'no_atendida'),
        'abiertos': sum(1 for r in regs if r['resultado'] == 'abierto'),
        'respuesta_prom': round(sum(mins) / len(mins), 1) if mins else None,
        'por_sucursal': [{'nombre': NOMBRE_SUCURSAL.get(k, k), 'id': k, 'n': v}
                         for k, v in Counter(r['sucursal'] for r in regs).most_common()],
        'por_area': _top(Counter(r['area'] for r in regs), 20),
        'por_colaborador': _top(por_colab, 15),
        'historico': [{'mes': f'{anio}-{i:02d}', 'n': hist.get(f'{anio}-{i:02d}', 0)} for i in range(1, 13)],
        'detalle': regs,
    })


@router.get('/export')
async def exportar(tipo: str = None, sucursal: str = None, area: str = None, resultado: str = None,
                   desde: str = None, hasta: str = None, q: str = None, user=Depends(require_reports_access)):
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment

    f = _filtro(user, tipo, sucursal, area, resultado, desde, hasta, q)
    regs = await db.bitacora.find(f, {'_id': 0}).sort([('fecha', 1), ('hora', 1)]).to_list(50000)
    wb = Workbook()
    ws = wb.active
    ws.title = 'Bitácora'
    cols = [('Fecha', 12), ('Hora', 8), ('Tipo', 22), ('Sucursal', 16), ('Área', 14), ('Ubicación', 14),
            ('Avisado a', 22), ('Medio', 10), ('Resultado', 14), ('Atendió', 22), ('Hora de llegada', 10),
            ('Minutos', 9), ('Descripción', 80), ('Registró', 22)]
    ws.append([c for c, _ in cols])
    head = PatternFill('solid', fgColor='1E395E')
    for c in ws[1]:
        c.font = Font(bold=True, color='FFFFFF')
        c.fill = head
    for r in regs:
        ws.append([r['fecha'], r['hora'], TIPOS.get(r['tipo'], r['tipo']), NOMBRE_SUCURSAL.get(r['sucursal'], r['sucursal']),
                   r['area'], r.get('ubicacion', ''), r.get('avisado_nombre', ''), MEDIOS.get(r.get('medio'), ''),
                   RESULTADOS.get(r['tipo'], {}).get(r['resultado'], r['resultado']), r.get('atendio_nombre', ''),
                   r.get('hora_llegada', ''), r.get('minutos_respuesta'), r.get('descripcion', ''),
                   r.get('creado_por_nombre', '')])
    for i, (_, w) in enumerate(cols):
        ws.column_dimensions[chr(65 + i)].width = w
    for row in ws.iter_rows(min_row=2, min_col=13, max_col=13):
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical='top')
    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    fname = f'bitacora_{desde or "inicio"}_a_{hasta or today_local_str()}.xlsx'
    return StreamingResponse(buf, media_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                             headers={'Content-Disposition': f'attachment; filename="{fname}"'})


async def asegurar_indices():
    await db.bitacora.create_index([('is_deleted', 1), ('sucursal', 1), ('fecha', -1)])
    await db.bitacora.create_index([('mes', 1), ('tipo', 1)])
    await db.bitacora.create_index('id', unique=True)
