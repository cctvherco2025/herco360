"""Reportes ECCP (fases 2 a 4): caritas, decomisos, activación de productos,
soporte técnico, novedades y el tablero de etiquetas.

Mismo acceso que la bitácora (bitacora.py): `reportes` para ver lo de su
tienda, `reportes.todas` para todas y `reportes.bitacora` para registrar.

- Caritas: un conteo por sucursal y día; cada carita triste abre una queja
  «por investigar» en la bitácora (tipo queja, resultado pendiente).
- Decomisos: un registro con varios productos; el total se calcula aquí.
- Activación, soporte técnico y novedades: capturas sencillas por mes.
- Etiquetas: sale de las auditorías de etiquetas que ya existen.
"""
import json
import logging
import re
from collections import Counter, defaultdict
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

import storage
from bitacora import NOMBRE_SUCURSAL, _alcance, registra, ve_todas
from core import db, now_iso, new_id, require_reports_access, serialize_doc, today_local_str
from models import SUCURSALES

router = APIRouter(prefix='/eccp', tags=['eccp'])
logger = logging.getLogger('eccp')

FECHA = re.compile(r'^\d{4}-\d{2}-\d{2}$')
MES = re.compile(r'^\d{4}-\d{2}$')
MAX_FOTO = 8 * 1024 * 1024
MAX_FOTOS = 6

DECOMISO_TIPOS = ['Sin facturar', 'Robo / hurto', 'Mal etiquetado', 'Mal facturado', 'Sobrefacturación',
                  'Doble ticket en entrega', 'Mal entregado', 'Producto en basura', 'Otro']
DECOMISO_AREAS = ['Caja', 'Entrega', 'Mostrador', 'SAC', 'Herramienta', 'Hogar', 'Ferretería', 'Fontanería',
                  'Electricidad', 'Pinturas', 'Revestimiento', 'Tras tienda', 'Bodega', 'Ninguna']
SOPORTE_TIPOS = ['Mantenimiento correctivo', 'Mantenimiento preventivo', 'Enfoque', 'Reubicación', 'Instalación de cámara',
                 'Instalación de cámara + cable', 'Instalación de cable', 'Reemplazo de cable', 'Otro']
ACTIVACION_AREAS = ['Caja', 'Entrega', 'Mostrador', 'Herramienta', 'Hogar', 'Ferretería', 'Otra']


def _s(v, n=300):
    return (v or '').strip()[:n]


def _fecha(f):
    if not FECHA.match(f or ''):
        raise HTTPException(status_code=400, detail='Elige la fecha')
    if f > today_local_str():
        raise HTTPException(status_code=400, detail='La fecha no puede ser futura')
    return f


def _mes(m):
    if not MES.match(m or ''):
        raise HTTPException(status_code=400, detail='Elige el mes')
    return m


def _suc(s):
    if s not in SUCURSALES:
        raise HTTPException(status_code=400, detail='Sucursal inválida')
    return s


def _exigir(user):
    if not registra(user):
        raise HTTPException(status_code=403, detail='No tienes permiso para registrar datos ECCP')


def _puede_cambiar(user, doc):
    _exigir(user)
    if doc.get('creado_por') != user['id'] and user.get('role') != 'admin':
        raise HTTPException(status_code=403, detail='Solo quien lo registró puede cambiarlo')


def _mes_anterior(mes):
    y, m = int(mes[:4]), int(mes[5:])
    return f'{y - 1}-12' if m == 1 else f'{y}-{m - 1:02d}'


def _meses_del_anio(mes):
    return [f'{mes[:4]}-{i:02d}' for i in range(1, 13)]


def _base(user, sucursal):
    return {'is_deleted': {'$ne': True}, **_alcance(user, sucursal)}


def _top(c: Counter, n=15):
    return [{'nombre': k, 'n': v} for k, v in c.most_common(n)]


def _marcar(items, user):
    for it in items:
        it['puede_editar'] = registra(user) and (it.get('creado_por') == user['id'] or user.get('role') == 'admin')
    return items


@router.get('/meta')
async def meta(user=Depends(require_reports_access)):
    return {'decomiso_tipos': DECOMISO_TIPOS, 'decomiso_areas': DECOMISO_AREAS,
            'soporte_tipos': SOPORTE_TIPOS, 'activacion_areas': ACTIVACION_AREAS}


# --------------------------------------------------------------------------- #
#  Fotos (decomisos y novedades)
# --------------------------------------------------------------------------- #
async def _subir(carpeta, rid, f: UploadFile):
    data = await f.read()
    if not data:
        return None
    if len(data) > MAX_FOTO:
        raise HTTPException(status_code=400, detail='Una foto supera los 8 MB')
    ctype = storage.tipo_foto(f.content_type)
    fid = new_id()
    ext = 'png' if 'png' in ctype else ('webp' if 'webp' in ctype else 'jpg')
    path = f'{storage.APP_NAME}/eccp/{carpeta}/{rid}/{fid}.{ext}'
    try:
        await storage.put_object(path, data, ctype)
    except Exception as e:
        logger.error(f'foto eccp: {e}')
        raise HTTPException(status_code=502, detail='No se pudo subir una foto')
    return {'id': fid, 'path': path, 'content_type': ctype}


async def _mandar_foto(coleccion, rid, fid, user):
    doc = await db[coleccion].find_one({'id': rid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not doc:
        raise HTTPException(status_code=404, detail='No encontrado')
    if doc.get('sucursal'):
        _alcance(user, doc['sucursal'])
    fotos = doc.get('fotos') or [x.get('foto') for x in doc.get('items') or [] if x.get('foto')]
    foto = next((f for f in fotos if f and f['id'] == fid), None)
    if not foto:
        raise HTTPException(status_code=404, detail='Foto no encontrada')
    obj = await storage.abrir(foto['path'])
    return obj.respuesta(foto.get('content_type'), headers={'Cache-Control': 'private, max-age=3600'})


# --------------------------------------------------------------------------- #
#  Caritas (fase 2)
# --------------------------------------------------------------------------- #
class ConteoInput(BaseModel):
    fecha: str
    sucursal: str
    felices: int
    tristes: int


def _queja_carita(conteo, n, total, user):
    return {
        'id': new_id(), 'tipo': 'queja', 'fecha': conteo['fecha'], 'mes': conteo['mes'], 'hora': '',
        'sucursal': conteo['sucursal'], 'area': '', 'ubicacion': '', 'observacion': '',
        'avisado_id': '', 'avisado_nombre': '', 'medio': '', 'resultado': 'pendiente',
        'atendio_id': '', 'atendio_nombre': '', 'hora_llegada': '', 'minutos_respuesta': None, 'llevo': '',
        'descripcion': f'Carita triste {n} de {total} del día. Por investigar.',
        'conteo_id': conteo['id'], 'carita_num': n,
        'creado_por': user['id'], 'creado_por_nombre': user['name'], 'created_at': now_iso(), 'is_deleted': False,
    }


@router.get('/caritas')
async def caritas(mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    _mes(mes)
    base = _base(user, sucursal)
    conteos = await db.caritas_conteo.find({**base, 'mes': mes}, {'_id': 0}).sort('fecha', -1).to_list(2000)
    quejas = await db.bitacora.find({**base, 'mes': mes, 'tipo': 'queja', 'is_deleted': False}, {'_id': 0}).to_list(20000)
    pend = defaultdict(lambda: {'pendientes': 0, 'total': 0})
    for q in quejas:
        if q.get('conteo_id'):
            g = pend[(q['sucursal'], q['fecha'])]
            g['total'] += 1
            g['pendientes'] += q['resultado'] == 'pendiente'
    pendientes = sorted(({'sucursal': s, 'nombre': NOMBRE_SUCURSAL.get(s, s), 'fecha': f, **v}
                         for (s, f), v in pend.items() if v['pendientes']), key=lambda x: x['fecha'], reverse=True)
    suc_visibles = SUCURSALES if (ve_todas(user) and not sucursal) else [base['sucursal']]
    resumen = []
    for s in suc_visibles:
        cs = [c for c in conteos if c['sucursal'] == s]
        qs = [q for q in quejas if q['sucursal'] == s]
        fel, tri = sum(c['felices'] for c in cs), sum(c['tristes'] for c in cs)
        resumen.append({'sucursal': s, 'nombre': NOMBRE_SUCURSAL.get(s, s), 'felices': fel, 'tristes': tri,
                        'pct': round(fel * 100 / (fel + tri), 2) if fel + tri else None, 'dias': len(cs),
                        'quejas': len(qs), 'pendientes': sum(1 for q in qs if q['resultado'] == 'pendiente')})
    res = Counter(q['resultado'] for q in quejas)
    return serialize_doc({'conteos': _marcar(conteos, user), 'pendientes': pendientes, 'resumen': resumen,
                          'investigacion': {k: res.get(k, 0) for k in ('pendiente', 'erroneo', 'insatisfecho', 'molesto')},
                          'total_quejas': len(quejas), 'relevantes': sum(1 for q in quejas if _relevante(q))})


@router.get('/caritas/pendientes')
async def caritas_pendientes(sucursal: str, fecha: str, user=Depends(require_reports_access)):
    _alcance(user, sucursal)
    qs = await db.bitacora.find({'is_deleted': False, 'tipo': 'queja', 'sucursal': sucursal, 'fecha': fecha,
                                 'conteo_id': {'$exists': True}}, {'_id': 0}).sort('carita_num', 1).to_list(500)
    for q in qs:
        q['puede_editar'] = registra(user)
    return serialize_doc(qs)


def _limpiar_conteo(d: ConteoInput):
    if d.felices < 0 or d.tristes < 0 or d.felices > 100000 or d.tristes > 1000:
        raise HTTPException(status_code=400, detail='Revisa las cantidades')
    return {'fecha': _fecha(d.fecha), 'mes': d.fecha[:7], 'sucursal': _suc(d.sucursal),
            'felices': int(d.felices), 'tristes': int(d.tristes)}


@router.post('/caritas')
async def crear_conteo(data: ConteoInput, user=Depends(require_reports_access)):
    _exigir(user)
    c = _limpiar_conteo(data)
    _alcance(user, c['sucursal'])
    if await db.caritas_conteo.find_one({'sucursal': c['sucursal'], 'fecha': c['fecha'], 'is_deleted': {'$ne': True}}):
        raise HTTPException(status_code=409, detail='Ya hay un conteo de esa sucursal para ese día; edítalo')
    doc = {'id': new_id(), **c, 'creado_por': user['id'], 'creado_por_nombre': user['name'],
           'created_at': now_iso(), 'is_deleted': False}
    await db.caritas_conteo.insert_one(doc)
    if c['tristes']:
        await db.bitacora.insert_many([_queja_carita(doc, i, c['tristes'], user) for i in range(1, c['tristes'] + 1)])
    doc.pop('_id', None)
    return serialize_doc(doc)


@router.put('/caritas/{cid}')
async def editar_conteo(cid: str, data: ConteoInput, user=Depends(require_reports_access)):
    viejo = await db.caritas_conteo.find_one({'id': cid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not viejo:
        raise HTTPException(status_code=404, detail='Conteo no encontrado')
    _puede_cambiar(user, viejo)
    c = _limpiar_conteo(data)
    if (c['sucursal'], c['fecha']) != (viejo['sucursal'], viejo['fecha']):
        raise HTTPException(status_code=400, detail='No se puede cambiar la sucursal ni el día; bórralo y cárgalo de nuevo')
    quejas = await db.bitacora.find({'conteo_id': cid, 'is_deleted': False}, {'_id': 0}).sort('carita_num', 1).to_list(1000)
    sobran = 0 if viejo.get('origen') else len(quejas) - c['tristes']
    if sobran > 0:
        libres = [q for q in reversed(quejas) if q['resultado'] == 'pendiente'][:sobran]
        if len(libres) < sobran:
            raise HTTPException(status_code=400, detail='Hay quejas ya investigadas; no se puede bajar tanto el número de caritas tristes')
        await db.bitacora.update_many({'id': {'$in': [q['id'] for q in libres]}},
                                      {'$set': {'is_deleted': True, 'deleted_at': now_iso(), 'deleted_by': user['name']}})
    elif sobran < 0:
        hecho = {**viejo, **c}
        tope = max([q.get('carita_num', 0) for q in quejas] or [0])
        await db.bitacora.insert_many([_queja_carita(hecho, tope + i, c['tristes'], user) for i in range(1, -sobran + 1)])
    await db.caritas_conteo.update_one({'id': cid}, {'$set': {**c, 'updated_at': now_iso(), 'updated_by': user['name']}})
    return serialize_doc(await db.caritas_conteo.find_one({'id': cid}, {'_id': 0}))


@router.delete('/caritas/{cid}')
async def borrar_conteo(cid: str, user=Depends(require_reports_access)):
    c = await db.caritas_conteo.find_one({'id': cid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not c:
        raise HTTPException(status_code=404, detail='Conteo no encontrado')
    _puede_cambiar(user, c)
    if await db.bitacora.find_one({'conteo_id': cid, 'is_deleted': False, 'resultado': {'$ne': 'pendiente'}}):
        raise HTTPException(status_code=400, detail='Ese día ya tiene quejas investigadas; no se puede borrar')
    marca = {'$set': {'is_deleted': True, 'deleted_at': now_iso(), 'deleted_by': user['name']}}
    await db.bitacora.update_many({'conteo_id': cid}, marca)
    await db.caritas_conteo.update_one({'id': cid}, marca)
    return {'message': 'Conteo eliminado'}


@router.get('/tablero/caritas')
async def tablero_caritas(mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    _mes(mes)
    base = _base(user, sucursal)
    anio = _meses_del_anio(mes)
    filas = await db.caritas_conteo.find({**base, 'mes': {'$in': anio + [_mes_anterior(mes)]}}, {'_id': 0}).to_list(20000)
    por_mes = defaultdict(lambda: [0, 0])
    for f in filas:
        por_mes[f['mes']][0] += f['felices']
        por_mes[f['mes']][1] += f['tristes']
    pct = lambda fel, tri: round(fel * 100 / (fel + tri), 2) if fel + tri else None
    tendencia = [{'mes': m, 'felices': por_mes[m][0], 'tristes': por_mes[m][1], 'pct': pct(*por_mes[m])}
                 for m in anio if m <= mes]
    con_datos = [t for t in tendencia if t['pct'] is not None]
    actual, previo = por_mes[mes], por_mes[_mes_anterior(mes)]
    var = lambda a, b: round((a - b) * 100 / b, 1) if b else None
    por_suc = defaultdict(lambda: [0, 0])
    for f in filas:
        if f['mes'] == mes:
            por_suc[f['sucursal']][0] += f['felices']
            por_suc[f['sucursal']][1] += f['tristes']
    return {
        'felices': actual[0], 'tristes': actual[1], 'total': sum(actual), 'pct': pct(*actual),
        'var_felices': var(actual[0], previo[0]), 'var_tristes': var(actual[1], previo[1]),
        'adicionales': sum(actual) - sum(previo) if sum(previo) else None,
        'var_total': var(sum(actual), sum(previo)),
        'por_sucursal': [{'nombre': NOMBRE_SUCURSAL.get(s, s), 'felices': v[0], 'tristes': v[1], 'pct': pct(*v)}
                         for s, v in sorted(por_suc.items())],
        'tendencia': tendencia,
        'promedio': round(sum(t['pct'] for t in con_datos) / len(con_datos), 2) if con_datos else None,
        'mejor': max(con_datos, key=lambda t: t['pct']) if con_datos else None,
        'peor': min(con_datos, key=lambda t: t['pct']) if con_datos else None,
    }


def _relevante(q):
    """Las quejas traídas del Excel traen su marca «Relevantes»; las nuevas cuentan si son insatisfecho o molesto."""
    if 'relevante' in q:
        return bool(q['relevante'])
    return q.get('resultado') in ('insatisfecho', 'molesto')


@router.get('/tablero/quejas')
async def tablero_quejas(mes: str, sucursal: str = None, area: str = None, relevantes: bool = False,
                         user=Depends(require_reports_access)):
    _mes(mes)
    base = {'is_deleted': False, 'tipo': 'queja', **_alcance(user, sucursal)}
    if area:
        base['area'] = area
    if relevantes:
        base['$or'] = [{'relevante': True},
                       {'relevante': {'$exists': False}, 'resultado': {'$in': ['insatisfecho', 'molesto']}}]
    regs = await db.bitacora.find({**base, 'mes': mes}, {'_id': 0}).sort([('fecha', 1), ('hora', 1)]).to_list(20000)
    hist = Counter()
    async for r in db.bitacora.aggregate([{'$match': {**base, 'mes': {'$in': _meses_del_anio(mes)}}},
                                          {'$group': {'_id': '$mes', 'n': {'$sum': 1}}}]):
        hist[r['_id']] = r['n']
    res = Counter(r['resultado'] for r in regs)
    return serialize_doc({
        'total': len(regs), 'relevantes': sum(1 for r in regs if _relevante(r)), 'pendientes': res['pendiente'],
        'por_resultado': {k: res.get(k, 0) for k in ('pendiente', 'erroneo', 'insatisfecho', 'molesto')},
        'por_area': _top(Counter(r['area'] or ('Calificación sin queja' if r.get('ubicacion') == 'Calificación sin queja'
                                               else 'Sin área') for r in regs), 20),
        'historico': [{'mes': m, 'n': hist.get(m, 0)} for m in _meses_del_anio(mes)],
        'detalle': regs,
    })


# --------------------------------------------------------------------------- #
#  Decomisos (fase 3)
# --------------------------------------------------------------------------- #
def _limpiar_decomiso(p: dict) -> dict:
    tipo = _s(p.get('tipo'), 60)
    area = _s(p.get('area'), 60)
    if tipo not in DECOMISO_TIPOS:
        raise HTTPException(status_code=400, detail='Elige el tipo de decomiso')
    if area not in DECOMISO_AREAS:
        raise HTTPException(status_code=400, detail='Elige el área')
    productos = []
    for x in p.get('productos') or []:
        nombre = _s(x.get('nombre'), 200)
        try:
            cant = int(x.get('cantidad') or 0)
            valor = round(float(x.get('valor') or 0), 2)
        except (TypeError, ValueError):
            raise HTTPException(status_code=400, detail='Revisa cantidades y valores de los productos')
        if not nombre:
            continue
        if cant < 1 or cant > 10000 or valor < 0 or valor > 1_000_000:
            raise HTTPException(status_code=400, detail=f'Revisa la cantidad o el valor de «{nombre}»')
        productos.append({'nombre': nombre, 'cantidad': cant, 'valor': valor, 'total': round(cant * valor, 2)})
    if not productos:
        raise HTTPException(status_code=400, detail='Agrega al menos un producto')
    cajero = _s(p.get('cajero_nombre'), 120)
    if not cajero:
        raise HTTPException(status_code=400, detail='Indica el cajero o usuario')
    fecha = _fecha(p.get('fecha'))
    return {
        'fecha': fecha, 'mes': fecha[:7], 'sucursal': _suc(p.get('sucursal')), 'factura': _s(p.get('factura'), 40),
        'tipo': tipo, 'area': area, 'cajero_id': _s(p.get('cajero_id'), 60), 'cajero_nombre': cajero,
        'productos': productos, 'unidades': sum(x['cantidad'] for x in productos),
        'total': round(sum(x['total'] for x in productos), 2), 'observacion': _s(p.get('observacion'), 1000),
    }


def _json(data):
    try:
        return json.loads(data)
    except Exception:
        raise HTTPException(status_code=400, detail='Datos inválidos')


@router.get('/decomisos')
async def decomisos(mes: str, sucursal: str = None, area: str = None, tipo: str = None,
                    user=Depends(require_reports_access)):
    f = {**_base(user, sucursal), 'mes': _mes(mes)}
    if area:
        f['area'] = area
    if tipo:
        f['tipo'] = tipo
    items = await db.decomisos.find(f, {'_id': 0}).sort('fecha', -1).to_list(5000)
    todos = await db.decomisos.find({**_base(user, None), 'mes': mes}, {'_id': 0, 'sucursal': 1, 'total': 1}).to_list(20000)
    por = defaultdict(lambda: [0, 0.0])
    for d in todos:
        por[d['sucursal']][0] += 1
        por[d['sucursal']][1] += d['total']
    return serialize_doc({
        'items': _marcar(items, user),
        'por_sucursal': sorted(({'sucursal': s, 'nombre': NOMBRE_SUCURSAL.get(s, s), 'n': v[0], 'total': round(v[1], 2)}
                                for s, v in por.items()), key=lambda x: -x['total']),
        'total': round(sum(v[1] for v in por.values()), 2), 'cantidad': sum(v[0] for v in por.values()),
    })


@router.get('/decomisos/productos')
async def productos_sugeridos(q: str = '', user=Depends(require_reports_access)):
    """Productos de decomisos anteriores con su último valor (para no escribirlos de nuevo)."""
    match = {'is_deleted': {'$ne': True}}
    pipe = [{'$match': match}, {'$sort': {'created_at': -1}}, {'$unwind': '$productos'}]
    if q.strip():
        pipe.append({'$match': {'productos.nombre': {'$regex': re.escape(q.strip()), '$options': 'i'}}})
    pipe += [{'$group': {'_id': {'$toLower': '$productos.nombre'}, 'nombre': {'$first': '$productos.nombre'},
                         'valor': {'$first': '$productos.valor'}}}, {'$sort': {'nombre': 1}}, {'$limit': 15}]
    return [{'name': r['nombre'], 'hint': f"L {r['valor']:,.2f}", 'valor': r['valor']}
            async for r in db.decomisos.aggregate(pipe)]


@router.get('/decomisos/cajero')
async def historial_cajero(nombre: str, mes: str, excluir: str = '', user=Depends(require_reports_access)):
    """Decomisos del mismo cajero en el mes (aviso de reincidencia)."""
    rx = {'$regex': f'^{re.escape(nombre.strip())}$', '$options': 'i'}
    items = await db.decomisos.find({**_base(user, None), 'mes': _mes(mes), 'cajero_nombre': rx, 'id': {'$ne': excluir}},
                                    {'_id': 0, 'fecha': 1, 'tipo': 1, 'total': 1, 'sucursal': 1}).sort('fecha', 1).to_list(100)
    return serialize_doc(items)


@router.post('/decomisos')
async def crear_decomiso(data: str = Form(...), fotos: List[UploadFile] = File(default=[]),
                         user=Depends(require_reports_access)):
    _exigir(user)
    campos = _limpiar_decomiso(_json(data))
    _alcance(user, campos['sucursal'])
    if len(fotos) > MAX_FOTOS:
        raise HTTPException(status_code=400, detail=f'Máximo {MAX_FOTOS} fotos')
    rid = new_id()
    subidas = [f for f in [await _subir('decomisos', rid, x) for x in fotos] if f]
    doc = {'id': rid, **campos, 'fotos': subidas, 'creado_por': user['id'], 'creado_por_nombre': user['name'],
           'created_at': now_iso(), 'is_deleted': False}
    await db.decomisos.insert_one(doc)
    doc.pop('_id', None)
    return serialize_doc(doc)


@router.put('/decomisos/{rid}')
async def editar_decomiso(rid: str, data: str = Form(...), fotos: List[UploadFile] = File(default=[]),
                          user=Depends(require_reports_access)):
    viejo = await db.decomisos.find_one({'id': rid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not viejo:
        raise HTTPException(status_code=404, detail='Decomiso no encontrado')
    _puede_cambiar(user, viejo)
    p = _json(data)
    campos = _limpiar_decomiso(p)
    _alcance(user, campos['sucursal'])
    quedan = [f for f in viejo.get('fotos', []) if f['id'] in set(p.get('fotos_conservar') or [])]
    if len(quedan) + len(fotos) > MAX_FOTOS:
        raise HTTPException(status_code=400, detail=f'Máximo {MAX_FOTOS} fotos')
    quedan += [f for f in [await _subir('decomisos', rid, x) for x in fotos] if f]
    await db.decomisos.update_one({'id': rid}, {'$set': {**campos, 'fotos': quedan, 'updated_at': now_iso(),
                                                         'updated_by': user['name']}})
    return serialize_doc(await db.decomisos.find_one({'id': rid}, {'_id': 0}))


@router.delete('/decomisos/{rid}')
async def borrar_decomiso(rid: str, user=Depends(require_reports_access)):
    d = await db.decomisos.find_one({'id': rid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not d:
        raise HTTPException(status_code=404, detail='Decomiso no encontrado')
    _puede_cambiar(user, d)
    await db.decomisos.update_one({'id': rid}, {'$set': {'is_deleted': True, 'deleted_at': now_iso(), 'deleted_by': user['name']}})
    return {'message': 'Decomiso eliminado'}


@router.get('/decomisos/{rid}/foto/{fid}')
async def foto_decomiso(rid: str, fid: str, user=Depends(require_reports_access)):
    return await _mandar_foto('decomisos', rid, fid, user)


@router.get('/tablero/decomisos')
async def tablero_decomisos(mes: str, sucursal: str = None, area: str = None, tipo: str = None, rango: str = None,
                            user=Depends(require_reports_access)):
    _mes(mes)
    base = _base(user, sucursal)
    if area:
        base['area'] = area
    if tipo:
        base['tipo'] = tipo
    if rango == 'mayor':
        base['total'] = {'$gt': 100}
    elif rango == 'menor':
        base['total'] = {'$lte': 100}
    regs = await db.decomisos.find({**base, 'mes': mes}, {'_id': 0}).sort('fecha', 1).to_list(20000)
    hist = Counter()
    async for r in db.decomisos.aggregate([{'$match': {**base, 'mes': {'$in': _meses_del_anio(mes)}}},
                                           {'$group': {'_id': '$mes', 'n': {'$sum': 1}}}]):
        hist[r['_id']] = r['n']
    return serialize_doc({
        'cantidad': len(regs), 'total': round(sum(r['total'] for r in regs), 2),
        'unidades': sum(r['unidades'] for r in regs),
        'por_area': _top(Counter(r['area'] for r in regs), 20),
        'por_tipo': _top(Counter(r['tipo'] for r in regs), 20),
        'por_colaborador': _top(Counter(r['cajero_nombre'] for r in regs), 15),
        'historico': [{'mes': m, 'n': hist.get(m, 0)} for m in _meses_del_anio(mes)],
        'detalle': regs,
    })


# --------------------------------------------------------------------------- #
#  Activación de productos, soporte técnico (fase 4)
# --------------------------------------------------------------------------- #
class ActivacionInput(BaseModel):
    fecha: str
    sucursal: str
    area: str
    responsable: str
    etiquetas: int = 0
    lanyard: int = 0
    observacion: Optional[str] = ''


class SoporteInput(BaseModel):
    fecha: str
    sucursal: str
    area: str
    tipo: str
    camaras: int = 0
    costo: float = 0
    descripcion: str


def _limpiar_activacion(d: ActivacionInput):
    if d.area not in ACTIVACION_AREAS:
        raise HTTPException(status_code=400, detail='Elige el área')
    if not _s(d.responsable):
        raise HTTPException(status_code=400, detail='Indica el responsable')
    if d.etiquetas < 0 or d.lanyard < 0 or d.etiquetas + d.lanyard == 0 or d.etiquetas + d.lanyard > 5000:
        raise HTTPException(status_code=400, detail='Indica cuántas etiquetas magnéticas o dispositivos lanyard')
    f = _fecha(d.fecha)
    return {'fecha': f, 'mes': f[:7], 'sucursal': _suc(d.sucursal), 'area': d.area,
            'responsable': _s(d.responsable, 120), 'etiquetas': d.etiquetas, 'lanyard': d.lanyard,
            'observacion': _s(d.observacion, 1000)}


def _limpiar_soporte(d: SoporteInput):
    if d.tipo not in SOPORTE_TIPOS:
        raise HTTPException(status_code=400, detail='Elige el tipo de trabajo')
    if not _s(d.area):
        raise HTTPException(status_code=400, detail='Indica el área o lugar')
    if not _s(d.descripcion):
        raise HTTPException(status_code=400, detail='Describe el trabajo')
    if d.camaras < 0 or d.camaras > 500 or d.costo < 0 or d.costo > 10_000_000:
        raise HTTPException(status_code=400, detail='Revisa cámaras y costo')
    f = _fecha(d.fecha)
    return {'fecha': f, 'mes': f[:7], 'sucursal': _suc(d.sucursal), 'area': _s(d.area, 120), 'tipo': d.tipo,
            'camaras': d.camaras, 'costo': round(d.costo, 2), 'descripcion': _s(d.descripcion, 2000)}


SIMPLES = {'activacion': ('eccp_activaciones', ActivacionInput, _limpiar_activacion),
           'soporte': ('eccp_soporte', SoporteInput, _limpiar_soporte)}


def _simple(clase):
    if clase not in SIMPLES:
        raise HTTPException(status_code=404, detail='No encontrado')
    return SIMPLES[clase]


@router.post('/registro/{clase}')
async def crear_simple(clase: str, data: dict, user=Depends(require_reports_access)):
    col, modelo, limpiar = _simple(clase)
    _exigir(user)
    campos = limpiar(modelo(**data))
    _alcance(user, campos['sucursal'])
    doc = {'id': new_id(), **campos, 'creado_por': user['id'], 'creado_por_nombre': user['name'],
           'created_at': now_iso(), 'is_deleted': False}
    await db[col].insert_one(doc)
    doc.pop('_id', None)
    return serialize_doc(doc)


@router.put('/registro/{clase}/{rid}')
async def editar_simple(clase: str, rid: str, data: dict, user=Depends(require_reports_access)):
    col, modelo, limpiar = _simple(clase)
    viejo = await db[col].find_one({'id': rid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not viejo:
        raise HTTPException(status_code=404, detail='Registro no encontrado')
    _puede_cambiar(user, viejo)
    campos = limpiar(modelo(**data))
    _alcance(user, campos['sucursal'])
    await db[col].update_one({'id': rid}, {'$set': {**campos, 'updated_at': now_iso(), 'updated_by': user['name']}})
    return serialize_doc(await db[col].find_one({'id': rid}, {'_id': 0}))


@router.delete('/registro/{clase}/{rid}')
async def borrar_simple(clase: str, rid: str, user=Depends(require_reports_access)):
    col, _, _ = _simple(clase)
    viejo = await db[col].find_one({'id': rid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not viejo:
        raise HTTPException(status_code=404, detail='Registro no encontrado')
    _puede_cambiar(user, viejo)
    await db[col].update_one({'id': rid}, {'$set': {'is_deleted': True, 'deleted_at': now_iso(), 'deleted_by': user['name']}})
    return {'message': 'Registro eliminado'}


@router.get('/tablero/activacion')
async def tablero_activacion(mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    _mes(mes)
    base = _base(user, sucursal)
    regs = await db.eccp_activaciones.find({**base, 'mes': {'$in': [mes, _mes_anterior(mes)]}}, {'_id': 0}).sort('fecha', 1).to_list(20000)
    act = [r for r in regs if r['mes'] == mes]
    ant = [r for r in regs if r['mes'] != mes]

    def doble(clave):
        d = defaultdict(lambda: [0, 0])
        for r in act:
            k = NOMBRE_SUCURSAL.get(r[clave], r[clave]) if clave == 'sucursal' else r[clave]
            d[k][0] += r['etiquetas']
            d[k][1] += r['lanyard']
        return [{'nombre': k, 'etiquetas': v[0], 'lanyard': v[1]} for k, v in sorted(d.items(), key=lambda x: -sum(x[1]))]
    resp = Counter()
    for r in act:
        resp[r['responsable']] += r['etiquetas'] + r['lanyard']
    return serialize_doc({
        'etiquetas': sum(r['etiquetas'] for r in act), 'lanyard': sum(r['lanyard'] for r in act),
        'etiquetas_ant': sum(r['etiquetas'] for r in ant), 'lanyard_ant': sum(r['lanyard'] for r in ant),
        'por_sucursal': doble('sucursal'), 'por_area': doble('area'), 'por_responsable': _top(resp, 20),
        'detalle': _marcar(act, user),
    })


@router.get('/tablero/soporte')
async def tablero_soporte(mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    _mes(mes)
    regs = await db.eccp_soporte.find({**_base(user, sucursal), 'mes': mes}, {'_id': 0}).sort('fecha', 1).to_list(20000)
    cams = Counter()
    for r in regs:
        cams[NOMBRE_SUCURSAL.get(r['sucursal'], r['sucursal'])] += r['camaras']
    return serialize_doc({
        'asistencias': len(regs), 'costo': round(sum(r['costo'] for r in regs), 2),
        'camaras': sum(r['camaras'] for r in regs),
        'por_tipo': _top(Counter(r['tipo'] for r in regs), 10),
        'camaras_por_sucursal': [{'nombre': k, 'n': v} for k, v in cams.most_common()],
        'detalle': _marcar(regs, user),
    })


# --------------------------------------------------------------------------- #
#  Etiquetas (R7): de las auditorías de etiquetas
# --------------------------------------------------------------------------- #
async def _etiquetas_regs(f):
    regs = await db.etiquetas_auditorias.find(f, {'_id': 0, 'sucursal': 1, 'departamento': 1, 'total': 1, 'correctas': 1,
                                                  'precio_incorrecto': 1, 'sin_etiqueta': 1, 'deterioradas': 1}).to_list(20000)
    # Meses antes del módulo de auditorías: el histórico del Excel ECCP, solo en las tiendas sin auditorías ese mes
    con_auditoria = {r['sucursal'] for r in regs}
    regs += [r async for r in db.eccp_etiquetas_hist.find({**f, 'sucursal': {'$nin': list(con_auditoria)}}, {'_id': 0})
             if not f.get('sucursal') or r['sucursal'] == f['sucursal']]
    return regs


@router.get('/tablero/etiquetas')
async def tablero_etiquetas(mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    _mes(mes)
    f = {'mes': mes, **_alcance(user, sucursal)}
    regs = await _etiquetas_regs(f)

    def doble(clave):
        d = defaultdict(lambda: [0, 0])
        for r in regs:
            k = NOMBRE_SUCURSAL.get(r[clave], r[clave]) if clave == 'sucursal' else r[clave]
            d[k][0] += r.get('correctas', 0)
            d[k][1] += r.get('total', 0) - r.get('correctas', 0)
        return [{'nombre': k, 'bien': v[0], 'mal': v[1]} for k, v in sorted(d.items(), key=lambda x: -sum(x[1]))]
    bien = sum(r.get('correctas', 0) for r in regs)
    return {'auditorias': len(regs), 'bien': bien, 'mal': sum(r.get('total', 0) for r in regs) - bien,
            'precio_incorrecto': sum(r.get('precio_incorrecto', 0) for r in regs),
            'sin_etiqueta': sum(r.get('sin_etiqueta', 0) for r in regs),
            'deterioradas': sum(r.get('deterioradas', 0) for r in regs),
            'por_sucursal': doble('sucursal'), 'por_departamento': doble('departamento')}


# --------------------------------------------------------------------------- #
#  Novedades (R10): proyectos y avisos del mes, con fotos
# --------------------------------------------------------------------------- #
@router.get('/novedades')
async def novedades(mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    f = {'is_deleted': {'$ne': True}, 'mes': _mes(mes)}
    if ve_todas(user):
        if sucursal:
            f['sucursal'] = {'$in': [sucursal, '']}
    else:
        f['sucursal'] = {'$in': [(user.get('sucursal') or '').strip() or '__ninguna__', '']}
    items = await db.eccp_novedades.find(f, {'_id': 0}).sort('created_at', -1).to_list(500)
    return serialize_doc(_marcar(items, user))


@router.post('/novedades')
async def guardar_novedad(data: str = Form(...), fotos: List[UploadFile] = File(default=[]),
                          user=Depends(require_reports_access)):
    """Crea o edita (con `id`) una novedad. `items`: [{texto, foto_id?, nueva?: índice en `fotos`}]."""
    _exigir(user)
    p = _json(data)
    titulo = _s(p.get('titulo'), 160)
    if not titulo:
        raise HTTPException(status_code=400, detail='Escribe el título')
    mes = _mes(p.get('mes'))
    sucursal = p.get('sucursal') or ''
    if sucursal:
        _alcance(user, _suc(sucursal))
    elif not ve_todas(user):
        raise HTTPException(status_code=403, detail='Elige tu tienda')
    if len(fotos) > 12:
        raise HTTPException(status_code=400, detail='Máximo 12 fotos nuevas')
    viejo = None
    if p.get('id'):
        viejo = await db.eccp_novedades.find_one({'id': p['id'], 'is_deleted': {'$ne': True}}, {'_id': 0})
        if not viejo:
            raise HTTPException(status_code=404, detail='Novedad no encontrada')
        _puede_cambiar(user, viejo)
    rid = viejo['id'] if viejo else new_id()
    previas = {x['foto']['id']: x['foto'] for x in (viejo or {}).get('items', []) if x.get('foto')}
    subidas = [await _subir('novedades', rid, f) for f in fotos]
    items = []
    for x in p.get('items') or []:
        foto = previas.get(x.get('foto_id'))
        if isinstance(x.get('nueva'), int) and 0 <= x['nueva'] < len(subidas):
            foto = subidas[x['nueva']]
        texto = _s(x.get('texto'), 600)
        if foto or texto:
            items.append({'texto': texto, 'foto': foto})
    if not items:
        raise HTTPException(status_code=400, detail='Agrega al menos una foto o un texto')
    campos = {'titulo': titulo, 'mes': mes, 'sucursal': sucursal, 'items': items}
    if viejo:
        await db.eccp_novedades.update_one({'id': rid}, {'$set': {**campos, 'updated_at': now_iso(), 'updated_by': user['name']}})
    else:
        await db.eccp_novedades.insert_one({'id': rid, **campos, 'creado_por': user['id'], 'creado_por_nombre': user['name'],
                                           'created_at': now_iso(), 'is_deleted': False})
    return serialize_doc(await db.eccp_novedades.find_one({'id': rid}, {'_id': 0}))


@router.delete('/novedades/{rid}')
async def borrar_novedad(rid: str, user=Depends(require_reports_access)):
    n = await db.eccp_novedades.find_one({'id': rid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not n:
        raise HTTPException(status_code=404, detail='Novedad no encontrada')
    _puede_cambiar(user, n)
    await db.eccp_novedades.update_one({'id': rid}, {'$set': {'is_deleted': True, 'deleted_at': now_iso(), 'deleted_by': user['name']}})
    return {'message': 'Novedad eliminada'}


@router.get('/novedades/{rid}/foto/{fid}')
async def foto_novedad(rid: str, fid: str, user=Depends(require_reports_access)):
    n = await db.eccp_novedades.find_one({'id': rid, 'is_deleted': {'$ne': True}}, {'_id': 0})
    if not n:
        raise HTTPException(status_code=404, detail='No encontrado')
    if n.get('sucursal'):
        _alcance(user, n['sucursal'])
    foto = next((x['foto'] for x in n.get('items', []) if x.get('foto') and x['foto']['id'] == fid), None)
    if not foto:
        raise HTTPException(status_code=404, detail='Foto no encontrada')
    obj = await storage.abrir(foto['path'])
    return obj.respuesta(foto.get('content_type'), headers={'Cache-Control': 'private, max-age=3600'})


async def asegurar_indices():
    await db.caritas_conteo.create_index([('sucursal', 1), ('fecha', 1)])
    await db.caritas_conteo.create_index('mes')
    await db.decomisos.create_index([('mes', 1), ('sucursal', 1)])
    await db.eccp_activaciones.create_index([('mes', 1), ('sucursal', 1)])
    await db.eccp_soporte.create_index([('mes', 1), ('sucursal', 1)])
    await db.eccp_novedades.create_index([('mes', 1), ('sucursal', 1)])
    await db.bitacora.create_index('conteo_id', sparse=True)


# --------------------------------------------------------------------------- #
#  Datos por renglón para los tableros estilo Power BI (filtran en el navegador)
# --------------------------------------------------------------------------- #
ETIQUETA_QUEJA = {'pendiente': 'Por investigar', 'erroneo': 'Erróneo', 'insatisfecho': 'Insatisfecho', 'molesto': 'Molesto'}


def _area_txt(r):
    if r.get('area'):
        return r['area']
    return 'Calificación sin queja' if r.get('ubicacion') == 'Calificación sin queja' else 'Sin área'


@router.get('/datos/{reporte}')
async def datos_reporte(reporte: str, mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    """Renglones del mes de un reporte, ya con nombres para mostrar; los filtros y gráficos se arman en el navegador."""
    _mes(mes)
    f = {**_base(user, sucursal), 'mes': mes}
    nom = lambda s: NOMBRE_SUCURSAL.get(s, s)
    filas = []
    if reporte == 'decomisos':
        async for d in db.decomisos.find(f, {'_id': 0}).sort('fecha', 1):
            for p in d.get('productos') or []:
                filas.append({'dia': d['fecha'], 'sucursal': nom(d['sucursal']), 'area': d.get('area') or 'Ninguna',
                              'colaborador': d.get('cajero_nombre') or 'Sin cajero', 'factura': d.get('factura') or '',
                              'producto': p['nombre'], 'cantidad': p['cantidad'], 'total': p['total'], 'tipo': d['tipo'],
                              'mayor': 'Mayor a L 100' if p['total'] > 100 else 'Hasta L 100'})
    elif reporte in ('quejas', 'cliente', 'colaborador', 'no_asistencia'):
        fb = {**f, 'is_deleted': False}
        if reporte == 'quejas':
            fb['tipo'] = 'queja'
        elif reporte == 'no_asistencia':
            fb['resultado'] = 'no_atendida'
        else:
            fb.update({'tipo': reporte, 'resultado': {'$ne': 'no_atendida'}})
        async for r in db.bitacora.find(fb, {'_id': 0}).sort([('fecha', 1), ('hora', 1)]):
            fila = {'dia': r['fecha'], 'hora': r.get('hora') or '', 'sucursal': nom(r['sucursal']), 'area': _area_txt(r)}
            if reporte == 'quejas':
                obs = r.get('observacion') or ''
                fila.update({'queja': (r.get('descripcion') or '').split(' Revisión: ')[0], 'observacion': obs,
                             'relevante': 'Relevantes' if _relevante(r) else 'NO',
                             'tipo': ETIQUETA_QUEJA.get(r['resultado'], r['resultado'])})
            else:
                quien = r.get('avisado_nombre') if reporte == 'no_asistencia' else (r.get('atendio_nombre') or r.get('avisado_nombre'))
                fila.update({'descripcion': r.get('descripcion') or '', 'responsable': (quien or 'Sin dato').strip()})
            filas.append(fila)
    elif reporte == 'caritas':
        async for c in db.caritas_conteo.find(f, {'_id': 0}).sort('fecha', 1):
            filas.append({'dia': c['fecha'], 'sucursal': nom(c['sucursal']), 'feliz': c['felices'], 'triste': c['tristes']})
    elif reporte == 'activacion':
        async for a in db.eccp_activaciones.find(f, {'_id': 0}).sort('fecha', 1):
            filas.append({'dia': a['fecha'], 'sucursal': nom(a['sucursal']), 'area': a['area'],
                          'responsable': a.get('responsable') or 'Sin dato', 'etiquetas': a['etiquetas'], 'lanyard': a['lanyard']})
    elif reporte == 'etiquetas':
        for r in await _etiquetas_regs({k: v for k, v in f.items() if k != 'is_deleted'}):
            bien = r.get('correctas', 0)
            filas.append({'sucursal': nom(r['sucursal']), 'area': r.get('departamento') or 'Sin área',
                          'bien': bien, 'mal': r.get('total', 0) - bien})
    elif reporte == 'soporte':
        async for x in db.eccp_soporte.find(f, {'_id': 0}).sort('fecha', 1):
            filas.append({'dia': x['fecha'], 'sucursal': nom(x['sucursal']), 'area': x['area'], 'tipo': x['tipo'],
                          'camaras': x['camaras'], 'costo': x['costo'], 'descripcion': x['descripcion']})
    else:
        raise HTTPException(status_code=404, detail='Reporte no encontrado')
    return {'filas': filas}


@router.get('/datos-anio/decomisos')
async def datos_anio_decomisos(mes: str, sucursal: str = None, user=Depends(require_reports_access)):
    """Histórico de decomisos: un renglón ligero por producto en los 12 meses del año de `mes`,
    con los mismos campos que filtran el tablero (para que el histórico responda a los filtros)."""
    _mes(mes)
    f = {**_base(user, sucursal), 'mes': {'$in': _meses_del_anio(mes)}}
    nom = lambda s: NOMBRE_SUCURSAL.get(s, s)
    filas = []
    async for d in db.decomisos.find(f, {'_id': 0, 'mes': 1, 'sucursal': 1, 'area': 1, 'cajero_nombre': 1, 'tipo': 1,
                                         'productos.total': 1}):
        for p in d.get('productos') or []:
            filas.append({'mes': d['mes'], 'sucursal': nom(d['sucursal']), 'area': d.get('area') or 'Ninguna',
                          'colaborador': d.get('cajero_nombre') or 'Sin cajero', 'tipo': d['tipo'],
                          'mayor': 'Mayor a L 100' if p['total'] > 100 else 'Hasta L 100'})
    return {'filas': filas}
