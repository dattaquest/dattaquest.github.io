"""Importa las columnas técnicas de boletines públicos de Santa Fe y Tandil."""
import argparse
import hashlib
import json
import re
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen

# La página del boletín puede cambiar de presentación. Se valida la proyección de las filas técnicas.
FINGERPRINTS = {
    "santafe-bo-20100330": "14d036dbce4b60c960d0f8ab20fbcc7b61cad9b0d54c1a46fbe7d0d7d7d31ddb",
    "santafe-bo-20170612": "24537077ecba72612e8b5b0740e49faf80498e29b0d27c9723a6515e0f08e48d",
    "santafe-bo-20180129": "4fc4aa15e1afacab21a29bf831da4ba364f0e785aebce2eac2f7b4eb35a7524a",
    "santafe-bo-20180305": "744fc3e5789779a66312e5fd47f71f2dbcd820885e2f0d6b8b4175116e75c07e",
    "santafe-bo-20180613": "7554fbe8e170aae02faf0ad1ec1265041cdbfe4a234002d5c4c6e4422e96575e",
    "santafe-bo-20180727": "b80b7c3e882fb572b59dd2009e7d4497a0ad4bc6757f9dfb8d21d8cc9ad2aa92",
    "santafe-bo-20181001": "d5295f692c493d8c2dd332e3a880f96d417949dfe40b20f6f6ee491a5d099091",
    "santafe-bo-20190215": "d96039961c55f8e4cb43e01abefee20e3c8e0adc3a9b349504b80633e033727a",
    "santafe-bo-20190513": "1275dccac65c46e5f1983634454247a4bc2a17ae3be5b8314605ed19d8113247",
    "santafe-bo-20190701": "41b048a68272cbdf4b577bbeb5f4ec415d922be8403cb88230520466ed5f6c7e",
    "santafe-bo-20220826": "40329e60b53aad0843f503b96a30f377865bf84bfcd7efaaea0c90a222943d80",
    "tandil-ordenanza-19281": "306b1640a980360af9f1db90d672c8ee6265853891b7669ef962b7f167a95ce9"
}

BO = 'https://www.santafe.gov.ar/boletinoficial/'
SOURCES = [
    ('20100330', 'recursos/boletines/30-03-2010avisospriv.htm'),
    ('20170612', 'ver.php?seccion=12-06-2017avisospriv.html'),
    ('20180129', 'ver.php?seccion=29-01-2018avisos.html'),
    ('20180305', 'recursos/boletines/05-03-2018avisospriv.html'),
    ('20180613', 'recursos/boletines/13-06-2018avisospriv.html'),
    ('20180727', 'recursos/boletines/27-07-2018avisospriv.html'),
    ('20181001', 'ver.php?seccion=01-10-2018avisospriv.html'),
    ('20190215', 'ver.php?seccion=2019/2019-02-15avisospriv.html'),
    ('20190513', 'ver.php?seccion=2019/2019-05-13avisospriv.html'),
    ('20190701', 'ver.php?seccion=2019/01-07-2019avisospriv.html'),
    ('20220826', 'ver.php?seccion=2022/2022-08-26avisospriv.html'),
]
TANDIL = 'https://sibom.slyt.gba.gob.ar/bulletins/15019/contents/2392091'
PLATE = r'(?:[A-Z]{2}\d{3}[A-Z]{2}|[A-Z]\d{3}[A-Z]{3}|[A-Z]{3}\d{3}|\d{3}[A-Z]{3})'
DATE = r'\d{1,2}/\d{1,2}/(?:\d{4}|\d{2})'
ALLOWED = set('AGRALE APPIA BAJAJ BETAMOTOR BMW BRAVA BRIDGESTONE CERRO CHEVROLET CITROEN CORVEN DAELIM DAIHATSU DODGE FIAT FORD GARELLI GILERA GUERRERO HONDA HYUNDAI JEEP JIANSHE JUKI KAWASAKI KELLER KYMCO MAVERICK MONDIAL MOTOMEL PEUGEOT RENAULT SIAMBRETTA SUZUKI TOYOTA YAMAHA ZANELLA'.split())
CANON = {'V.W.': 'VOLKSWAGEN', 'VW': 'VOLKSWAGEN', 'M BENZ': 'MERCEDES BENZ', 'MERCEDES BENZ': 'MERCEDES BENZ', 'VOLKSWAGEN': 'VOLKSWAGEN'}
BRANDS = '|'.join(re.escape(x) for x in sorted(ALLOWED | CANON.keys(), key=len, reverse=True))
KIND = r'(?:AUTO|MOTO|CICLO|A|M)'
OLD = re.compile(rf'^\d+ {DATE} ({PLATE}) \d+ {KIND} ({BRANDS})$')
REGULAR = re.compile(rf'^\d+ {DATE} \d+ (?:(?:RET|R) )?({PLATE}) {KIND} ({BRANDS})(?: |$)')
MUNICIPAL = re.compile(r'[a-o]\) .+? Marca (.+?) Dominio (.+?) Tipo (.+?) Modelo (\d{4})\.?$')


class Paragraphs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.current = None
        self.paragraphs = []

    def handle_starttag(self, tag, attrs):
        if tag == 'p':
            self.current = []
        if tag == 'br' and self.current is not None:
            self.current.append(' ')

    def handle_endtag(self, tag):
        if tag == 'p' and self.current is not None:
            self.paragraphs.append(' '.join(''.join(self.current).split()))
            self.current = None

    def handle_data(self, data):
        if self.current is not None:
            self.current.append(data)


def paragraphs(url, cache_dir, key):
    path = cache_dir / (key + '.html') if cache_dir else None
    if path and path.exists():
        raw = path.read_bytes()
    else:
        with urlopen(url, timeout=35) as response:
            raw = response.read()
        if path:
            path.write_bytes(raw)
    try:
        data = raw.decode('utf-8')
    except UnicodeDecodeError:
        data = raw.decode('cp1252', errors='replace')
    parser = Paragraphs()
    parser.feed(data)
    return parser.paragraphs


def santafe(lines, old):
    upper = [line.upper() for line in lines]
    if not any(('DOMINIO ACTA VEHICULO MARCA' if old else 'DOMINIO TIPO MARCA') in line for line in upper):
        raise ValueError('No se encontró la cabecera de columnas de Santa Fe')
    pattern = OLD if old else REGULAR
    result = set()
    for text in upper:
        match = pattern.match(text)
        if match:
            plate, brand = match.groups()
            result.add((plate, CANON.get(brand, brand), '', '', ''))
    return result


def tandil(lines):
    result = set()
    for line in lines:
        match = MUNICIPAL.fullmatch(line)
        if match:
            brand, plate, model, year = match.groups()
            plate = plate.replace(' ', '')
            if re.fullmatch(PLATE, plate):
                result.add((plate, brand, model, '', year))
    if len(result) != 15:
        raise ValueError('Revisar la Ordenanza 19281 de Tandil')
    return result


def build(cache_dir=None):
    if cache_dir:
        cache_dir.mkdir(parents=True, exist_ok=True)
    blocks = {}
    observations = defaultdict(set)
    for key, path in SOURCES + [('20260514', TANDIL)]:
        is_tandil = path == TANDIL
        url = path if is_tandil else BO + path
        lines = paragraphs(url, cache_dir, key)
        rows = tandil(lines) if is_tandil else santafe(lines, key == '20100330')
        if not rows:
            raise ValueError(f'Sin filas verificables en {url}')
        for plate, make, *_ in rows:
            observations[plate].add(make)
        date = f'{key[6:8]}/{key[4:6]}/{key[:4]}'
        identifier = 'tandil-ordenanza-19281' if is_tandil else 'santafe-bo-' + key
        blocks[identifier] = ({'nombre': 'Tandil — Ordenanza 19.281/2026' if is_tandil else 'Santa Fe — Boletín Oficial municipal publicado en el Boletín provincial', 'fecha': date, 'historico': True, 'url': url}, rows)
    result = {}
    for name, (metadata, rows) in blocks.items():
        result[name] = dict(metadata, registros={plate: list(fields) for plate, *fields in sorted(rows) if len(observations[plate]) == 1})
    for key, source in result.items():
        content = json.dumps(source['registros'], ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode()
        if hashlib.sha256(content).hexdigest() != FINGERPRINTS[key]:
            raise ValueError(f'Revisar las filas históricas de {key} antes de publicar')
    return {'schema': 3, 'fuentes': result}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--cache-dir', type=Path)
    args = parser.parse_args()
    output = build(args.cache_dir)
    args.output.write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
