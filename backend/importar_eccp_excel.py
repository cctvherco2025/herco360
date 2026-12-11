"""Importa el histórico del Excel «Reporte mensual ECCP» a los reportes ECCP.

Uso (desde la carpeta backend):
    py -3 importar_eccp_excel.py "C:/ruta/Reporte mensual ECCP 2025.xlsx" --db herco360_prueba
    py -3 importar_eccp_excel.py ... --db herco360_prueba --aplicar

Sin --aplicar solo muestra lo que haría. Cada documento queda con
origen='excel_eccp'; al repetir la importación se reemplazan solo esos
(lo capturado en la app no se toca).

Hojas que entran:
  Reporte de Decomisos           -> decomisos (filas de la misma factura se juntan)
  Activaciones                   -> eccp_activaciones
  Asistencia al cliente por CCTV -> bitacora (cliente, atendida)
  No asistencias                 -> bitacora (cliente, no atendida)
  Asistencia al colaborador      -> bitacora (colaborador, resuelto)
  Quejas                         -> bitacora (queja) con su marca «Relevantes»
  Caritas                        -> caritas_conteo (sin crear quejas: ya vienen en Quejas)
  Soporte de Camaras             -> eccp_soporte
  Etiqueta                       -> eccp_etiquetas_hist (solo cuenta donde no hay auditorías)
"""
import argparse
import datetime as dt
import os
import re
import sys
import unicodedata
import uuid
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl
from dotenv import load_dotenv
from pymongo import MongoClient

ORIGEN = 'excel_eccp'
AUTOR = {'creado_por': 'importacion_excel', 'creado_por_nombre': 'Excel ECCP (histórico)'}
SUCURSAL = {'herco max': 'H1', 'herco centro': 'H2', 'herco sl': 'H4', 'herco ya': 'H5', 'herco juticalpa': 'H6'}


def sin_acentos(t):
    return ''.join(c for c in unicodedata.normalize('NFD', t) if unicodedata.category(c) != 'Mn')


def clave(t):
    return re.sub(r'\s+', ' ', sin_acentos(str(t or '')).strip().lower())


def limpio(t, n=2000):
    return re.sub(r'\s+', ' ', str(t or '').replace('\xa0', ' ')).strip()[:n]


AREAS_BIT = {  # bitácora
    'herramienta': 'Herramienta', 'herramientas': 'Herramienta', 'ferreteria': 'Ferretería', 'hogar': 'Hogar',
    'fontaneria': 'Fontanería', 'electricidad': 'Electricidad', 'pinturas': 'Pinturas', 'pintura': 'Pinturas',
    'iluminacion': 'Iluminación', 'revestimiento': 'Revestimiento', 'caja': 'Caja', 'entrega': 'Entrega',
    'entregas': 'Entrega', 'mostrador': 'Mostrador', 'sac': 'SAC', 'ferrecredito': 'SAC', 'parqueo': 'Parqueo',
    'tras tienda': 'Tras tienda', 'trastienda': 'Tras tienda', 'bodega': 'Bodega', 'taller': 'Taller',
}
AREAS_DEC = {**{k: v for k, v in AREAS_BIT.items()}, 'ninguna': 'Ninguna', 'parqueo': 'Ninguna', 'taller': 'Ninguna'}
TIPO_DEC = {
    'sin facturar': 'Sin facturar', 'robo': 'Robo / hurto', 'robo/hurto': 'Robo / hurto',
    'mal etiquetado': 'Mal etiquetado', 'mal facturado': 'Mal facturado', 'sobrefacturacion': 'Sobrefacturación',
    'doble ticket en entrega': 'Doble ticket en entrega', 'mal entregado': 'Mal entregado',
    'producto en basura': 'Producto en basura', 'iba en la basura': 'Producto en basura',
    'decomiso de ticket': 'Doble ticket en entrega',
}
TIPO_SOP = {
    'mantenimiento correctivo': 'Mantenimiento correctivo', 'mantenimiento preventivo': 'Mantenimiento preventivo',
    'enfoque': 'Enfoque', 'reubicacion': 'Reubicación', 'instalacion de camara': 'Instalación de cámara',
    'instalacion de camara + cable': 'Instalación de cámara + cable', 'instalacion de cable': 'Instalación de cable',
    'remplazo de cable': 'Reemplazo de cable', 'reemplazo de cable': 'Reemplazo de cable',
}
TIPO_QUEJA = {'erroneo': 'erroneo', 'insatifecho': 'insatisfecho', 'insatisfecho': 'insatisfecho', 'molesto': 'molesto'}

avisos = Counter()


def fecha(v):
    """datetime o texto d/m/aaaa; años mal escritos (2027, 2036, 3026, 2025-01) se corrigen a 2026."""
    if isinstance(v, dt.datetime):
        d = v.date()
    elif isinstance(v, str) and re.match(r'^\s*\d{1,2}/\d{1,2}/\d{4}\s*$', v):
        dd, mm, aa = (int(x) for x in v.strip().split('/'))
        try:
            d = dt.date(aa, mm, dd)
        except ValueError:
            return None
    else:
        return None
    if d.year > 2026 or (d.year == 2025 and d.month < 12):
        avisos['fecha con año corregido'] += 1
        d = d.replace(year=2026)
    return d.isoformat()


def hora(v):
    if isinstance(v, (dt.time, dt.datetime)):
        return f'{v.hour:02d}:{v.minute:02d}'
    m = re.match(r'^\s*(\d{1,2})\s*:\s*(\d{2})\s*(?::\d{2})?\s*([ap])?', str(v or '').lower())
    if not m:
        return ''
    h, mi, ap = int(m.group(1)), int(m.group(2)), m.group(3)
    if ap == 'p' and h < 12:
        h += 12
    if ap == 'a' and h == 12:
        h = 0
    return f'{h:02d}:{mi:02d}' if h < 24 and mi < 60 else ''


def numero(v):
    if isinstance(v, (int, float)):
        return float(v)
    t = re.sub(r'[^\d.,]', '', str(v or ''))
    if not t:
        return 0.0
    if '.' not in t and re.search(r',\d{2}$', t):  # «1,200,00» -> 1200.00
        t = t[:-3].replace(',', '') + '.' + t[-2:]
    t = t.replace(',', '')
    try:
        return float(t)
    except ValueError:
        return 0.0


def sucursal(v):
    s = SUCURSAL.get(clave(v))
    if not s:
        avisos[f'sucursal desconocida: {v!r}'] += 1
    return s


def filas(wb, nombre):
    ws = wb[nombre]
    rows = list(ws.iter_rows(values_only=True))
    return [r for r in rows[1:] if any(c not in (None, '') for c in r)]


def base(f):
    return {'id': str(uuid.uuid4()), 'fecha': f, 'mes': f[:7], 'origen': ORIGEN, **AUTOR,
            'created_at': dt.datetime.now(dt.timezone.utc).isoformat(), 'is_deleted': False}


AVISO = re.compile(r'^(?:se\s+(?:le\s+)?inform[oó]\s+)?(?:v[ií]a\s+(?:radio|tel[eé]fono|altavoz)\s+)?'
                   r'(?:a\s+la\s+|al\s+|a\s+)?(?:colaborador(?:a)?|coordinador(?:a)?|jef[ea](?:\s+de\s+\w+)?|gerente(?:\s+de\s+tienda)?|encargad[oa])?\s*,?\s*', re.I)


def avisado(t):
    t = limpio(t, 300)
    corto = AVISO.sub('', t).strip(' .,')
    return (corto if 0 < len(corto) <= 60 else t)[:120]


def medio(t):
    k = clave(t)
    if 'telefon' in k or 'llamad' in k:
        return 'telefono'
    if 'altavoz' in k or 'perifoneo' in k:
        return 'altavoz'
    if 'en persona' in k or 'personalmente' in k:
        return 'persona'
    return 'radio'


def registro(f, tipo, h, suc, area, resultado, descripcion, **extra):
    return {**base(f), 'tipo': tipo, 'hora': h, 'sucursal': suc, 'area': area, 'ubicacion': '',
            'observacion': '', 'avisado_id': '', 'avisado_nombre': '', 'medio': '' if tipo == 'queja' else 'radio',
            'resultado': resultado, 'atendio_id': '', 'atendio_nombre': '', 'hora_llegada': '',
            'minutos_respuesta': None, 'llevo': '', 'descripcion': descripcion, **extra}


def area_bit(v):
    k = clave(v)
    if k in ('', 'ninguna', 'calificacion sin queja', 'eccp', 'none'):
        return ''
    a = AREAS_BIT.get(k)
    if not a:
        avisos[f'área sin equivalente (queda «Otra»): {v!r}'] += 1
        return 'Otra'
    return a


def importar(wb):
    out = defaultdict(list)
    descartadas = Counter()

    # Bitácora: asistencia a clientes
    for r in filas(wb, 'Asistencia al cliente por CCTV'):
        f, s = fecha(r[0]), sucursal(r[2])
        if not (f and s):
            descartadas['cliente'] += 1
            continue
        desc = ' '.join(x for x in (limpio(r[4]), limpio(r[5]), limpio(r[6])) if x)
        out['bitacora'].append(registro(f, 'cliente', hora(r[1]), s, area_bit(r[3]), 'atendida', desc,
                                        avisado_nombre=avisado(r[5]), medio=medio(r[5]),
                                        atendio_nombre=limpio(r[7], 120) if isinstance(r[7], str) else ''))
    # No asistencias
    for r in filas(wb, 'No asistencias '):
        f, s = fecha(r[0]), sucursal(r[2])
        if not (f and s):
            descartadas['no asistencia'] += 1
            continue
        out['bitacora'].append(registro(f, 'cliente', hora(r[1]), s, area_bit(r[3]), 'no_atendida', limpio(r[4]),
                                        avisado_nombre=limpio(r[5], 120) or 'Categoría del área', medio=medio(r[4])))
    # Asistencia a colaboradores
    for r in filas(wb, 'Asistencia al colaborador'):
        f, s = fecha(r[0]), sucursal(r[2])
        if not (f and s):
            descartadas['colaborador'] += 1
            continue
        desc = ' '.join(x for x in (limpio(r[4]), limpio(r[5]), limpio(r[6])) if x)
        out['bitacora'].append(registro(f, 'colaborador', hora(r[1]), s, area_bit(r[3]), 'resuelto', desc,
                                        avisado_nombre=avisado(r[5]) or 'Sin dato', medio=medio(r[5]),
                                        atendio_nombre=limpio(r[7], 120)))
    # Quejas
    for r in filas(wb, 'Quejas'):
        f, s = fecha(r[0]), sucursal(r[2])
        if not (f and s and limpio(r[4])):
            descartadas['queja'] += 1
            continue
        res = TIPO_QUEJA.get(clave(r[5]), 'pendiente')
        sin_queja = clave(r[3]) == 'calificacion sin queja'
        desc = limpio(r[4])
        obs = limpio(r[6])
        out['bitacora'].append(registro(f, 'queja', hora(r[1]), s, area_bit(r[3]), res,
                                        (desc + (f' Revisión: {obs}' if obs else ''))[:2000],
                                        observacion=obs[:300], relevante=clave(r[7]) == 'relevantes',
                                        ubicacion='Calificación sin queja' if sin_queja else ''))

    # Caritas (días repetidos de una tienda se suman)
    dias = defaultdict(lambda: [0, 0])
    vistos = set()
    for r in filas(wb, 'Caritas'):
        f, s = fecha(r[0]), sucursal(r[4])
        if not (f and s) or r[1] in (None, '') or r[2] in (None, ''):
            descartadas['caritas (día sin conteo)'] += 1
            continue
        if (s, f, r[1], r[2]) in vistos:  # misma fila copiada dos veces: no se suma
            avisos['caritas: fila repetida (no se suma)'] += 1
            continue
        vistos.add((s, f, r[1], r[2]))
        dias[(s, f)][0] += int(numero(r[1]))
        dias[(s, f)][1] += int(numero(r[2]))
    for (s, f), (fel, tri) in sorted(dias.items()):
        out['caritas_conteo'].append({**base(f), 'sucursal': s, 'felices': fel, 'tristes': tri})

    # Decomisos: filas de la misma factura, día, tienda, cajero y tipo = un decomiso
    grupos = {}
    anterior = None
    for i, r in enumerate(filas(wb, 'Reporte de Decomisos')):
        f, s = fecha(r[0]), sucursal(r[8])
        nombre = limpio(r[2], 200) or ('Producto sin descripción' if numero(r[7]) else '')
        if not f and nombre and anterior:  # fila con producto pero sin fecha: la del renglón de arriba
            avisos['decomiso sin fecha (toma la del renglón anterior)'] += 1
            f = anterior
        anterior = f or anterior
        if not (f and s and nombre):
            descartadas['decomiso'] += 1
            continue
        tipo = TIPO_DEC.get(clave(r[9]).rstrip(), 'Otro')
        if tipo == 'Otro' and clave(r[9]):
            avisos[f'tipo de decomiso como «Otro»: {r[9]!r}'] += 1
        area = AREAS_DEC.get(clave(r[4]), 'Ninguna')
        cajero = limpio(r[5], 120)
        cajero = '' if clave(cajero) in ('ninguna', 'ninguno', 'n/a') else cajero
        factura = limpio(r[1], 40)
        cant = max(1, int(numero(r[3]) or 1))
        total = numero(r[7]) or cant * numero(r[6])  # el total del Excel manda
        valor = numero(r[6]) or total / cant
        k = (f, s, factura, clave(cajero), tipo) if factura else ('fila', i)
        g = grupos.setdefault(k, {**base(f), 'sucursal': s, 'factura': factura, 'tipo': tipo, 'area': area,
                                  'cajero_id': '', 'cajero_nombre': cajero or 'Sin cajero', 'productos': [],
                                  'observacion': '', 'fotos': []})
        g['productos'].append({'nombre': nombre, 'cantidad': cant, 'valor': round(valor, 2),
                               'total': round(total, 2)})
    for g in grupos.values():
        g['unidades'] = sum(p['cantidad'] for p in g['productos'])
        g['total'] = round(sum(p['total'] for p in g['productos']), 2)
        out['decomisos'].append(g)

    # Activaciones
    for r in filas(wb, 'Activaciones '):
        f, s = fecha(r[0]), sucursal(r[4])
        et, la = int(numero(r[2])), int(numero(r[3]))
        if not (f and s) or not (et or la):
            descartadas['activación (sin fecha o en cero)'] += 1
            continue
        area = AREAS_BIT.get(clave(r[1]), 'Otra')
        out['eccp_activaciones'].append({**base(f), 'sucursal': s, 'area': area if area in ('Caja', 'Entrega', 'Mostrador', 'Herramienta', 'Hogar', 'Ferretería') else 'Otra',
                                         'responsable': limpio(r[5], 120), 'etiquetas': et, 'lanyard': la,
                                         'observacion': ''})
    # Soporte de cámaras
    for r in filas(wb, 'Soporte de Camaras'):
        f, s = fecha(r[0]), sucursal(r[1])
        if not (f and s):
            descartadas['soporte'] += 1
            continue
        tipo = TIPO_SOP.get(clave(r[5]), 'Otro')
        resp = limpio(r[6], 200)
        out['eccp_soporte'].append({**base(f), 'sucursal': s, 'area': limpio(r[2], 120) or 'Sin dato', 'tipo': tipo,
                                    'camaras': int(numero(r[3])), 'costo': round(numero(r[7]), 2),
                                    'descripcion': limpio(r[4]) + (f' Responsable: {resp}.' if resp else '')})
    # Etiquetas
    for r in filas(wb, 'Etiqueta'):
        f, s = fecha(r[0]), sucursal(r[2])
        if not (f and s):
            descartadas['etiqueta'] += 1
            continue
        bien, mal = int(numero(r[3])), int(numero(r[4]))
        out['eccp_etiquetas_hist'].append({**base(f), 'sucursal': s, 'departamento': AREAS_BIT.get(clave(r[1]), limpio(r[1], 60)),
                                           'correctas': bien, 'total': bien + mal})
    return out, descartadas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('excel')
    ap.add_argument('--db', required=True, help='Nombre de la base (ej. herco360_prueba)')
    ap.add_argument('--aplicar', action='store_true', help='Escribir en la base (sin esto solo muestra)')
    a = ap.parse_args()
    load_dotenv(Path(__file__).parent / '.env')
    wb = openpyxl.load_workbook(a.excel, data_only=True, read_only=True)
    out, descartadas = importar(wb)

    for col, docs in out.items():
        meses = Counter(d['mes'] for d in docs)
        print(f'{col:22} {len(docs):6}  {min(meses)}..{max(meses)}')
    bit = Counter((d['tipo'], d['resultado']) for d in out['bitacora'])
    print('  bitácora por tipo:', dict(bit))
    print('  quejas relevantes:', sum(1 for d in out['bitacora'] if d.get('relevante')))
    print('  decomisos L', round(sum(d['total'] for d in out['decomisos']), 2), '-',
          sum(len(d['productos']) for d in out['decomisos']), 'productos')
    print('Filas sin fecha/sucursal (no entran):', dict(descartadas))
    for k, v in avisos.most_common():
        print(f'  aviso: {k} ({v})')

    if not a.aplicar:
        print('\nNo se escribió nada. Agrega --aplicar para importar.')
        return
    db = MongoClient(os.environ['MONGO_URL'])[a.db]
    for col, docs in out.items():
        borrados = db[col].delete_many({'origen': ORIGEN}).deleted_count
        db[col].insert_many(docs)
        print(f'{col}: {borrados} importados antes reemplazados, {len(docs)} nuevos')
    db.eccp_etiquetas_hist.create_index([('mes', 1), ('sucursal', 1)])
    print(f'Listo en {a.db}.')


if __name__ == '__main__':
    sys.exit(main())
