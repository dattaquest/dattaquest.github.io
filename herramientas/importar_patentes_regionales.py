"""Regenera el archivo regional a partir de las seis publicaciones originales."""
import argparse
import hashlib
import io
import json
import re
import subprocess
import tempfile
import unicodedata
import zipfile
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen
from xml.etree import ElementTree

OUTPUT = Path(__file__).resolve().parents[1] / "otros-servicios/informacion-patentes/data/vehiculos-regionales.json"
BARILOCHE = "https://www.bariloche.gov.ar/wp-content/uploads/2022/09/"
SOURCES = {
    "mendoza-bo": ("Mendoza — Boletín Oficial", "28/08/2024", "https://boe.mendoza.gov.ar/default/public/publico/verpdf/32178", "947126f60702c460d6a9f7e856026e9787046a343c66276a172fd7910b9ae9f4"),
    "venado-tuerto": ("Santa Fe — Municipalidad de Venado Tuerto", "Planilla 2025, publicada en junio de 2026", "https://venadotuerto.gob.ar/wp-content/uploads/2026/06/FINAL-Compactacion-2025.xlsx-Hoja1-1.pdf", "5da4a9e55a22ea313ad2262a9f3b267afc9c36b411776893cab4671897796354"),
    "bariloche-flota": ("Río Negro — Flota municipal de Bariloche", "Inventario 2026", "https://public.tableau.com/workbooks/Flotadevehculos2026.twb", "b02dd8d41b18ed37b3726bf25e2a676286872084496eec81738ae9d6b1d9351d"),
    "bariloche-escolar": ("Río Negro — Transporte escolar de Bariloche", "Planilla publicada en septiembre de 2022", BARILOCHE + "PLANILLA-TRANSPORTE-ESCOLAR-1.odt", "901f029644cfeb2fac2456aa8c34d0e7054511d8fe241e6a8b3f54e14060238a"),
    "bariloche-adaptado": ("Río Negro — Transporte adaptado de Bariloche", "Planilla publicada en septiembre de 2022", BARILOCHE + "PLANILLA-TRANSPORTE-PERSONA-CON-DISCAPACIDAD-1.odt", "2a2eda0f28c4a5c1ed57cf24972f48f512a97fe3c17e75a8b6f927cc55558167"),
    "bahia-ambiental": ("Provincia de Buenos Aires — Bahía Ambiental SAPEM", "Inventario publicado por Datos Bahía", "https://datos.bahia.gob.ar/dataset/6f4f9bde-f3a5-4a8c-9bed-c9b47c34bc45/resource/0fc51a7b-1a95-4093-afc7-31288891dcb3/download/sapem-28.xlsx", "c7e4c0fc8e259233afe91c91459843973c923c21f91ae468c0f1878961e0075b"),
}
PLATE = r"(?:[A-Z]{2}-?\d{3}-?[A-Z]{2}|[A-Z]{3}-?\d{3}|\d{3}-?[A-Z]{3}|[A-Z]-?\d{3}-?[A-Z]{3})"
TYPES = r"(?:AUTO|MOTO|PICK UP|CAMIONETA|CAMION|FURGON|UTILITARIO)"
BRANDS = (
    "MERCEDES BENZ|MERCEDES-BENZ|M. BENZ|MASSEY FERGUSON|NEW HOLLAND|"
    "ALFA ROMEO|VOLKSWAGEN|VOLKSWAG|VW|CHEVROLET|CHRYSLER|CITROEN|CITROËN|"
    "FORD|FIAT|RENAULT|PEUGEOT|IVECO|TOYOTA|NISSAN|HONDA|GILERA|GUERRERO|"
    "ZANELLA|CORVEN|MOTOMEL|MONDIAL|KELLER|YAMAHA|BRAVA|APPIA|MAVERICK|"
    "KYMCO|CERRO|IMSA|BETA|GARELLI|DAELIM|JINCHENG|LEGNANO|SUZUKI|"
    "DODGE|SIAM|OPEL|LADA|JEEP|GMC|IKA|MITSUBISHI|KIA|ISUZU|"
    "HYUNDAI|KEEWAY|JIANSHE|PAUNY|MARCELINI|HANOMAG|BOBCAT|CASE|SANY"
)
BRAND = re.compile(r"^(" + BRANDS + r")(?=$|[ /-])", re.I)
UNKNOWN = {"", "-", "SIN INFORMAR", "SIN DATO", "SIN DATOS", "S/D", "S/M", "S/N", "NO INFORMA"}
VEHICLE_CHARS = re.compile(r"^[\w +.,/()–-]{1,90}$")

def clean(value):
    text = " ".join(unicodedata.normalize("NFC", str(value or "")).upper().split())
    return "" if text in UNKNOWN else text

def technical(description, model="", year=""):
    """Separa solamente marcas literales conocidas. Nunca interpreta una serie o motor como modelo."""
    label, model, year = clean(description), clean(model), clean(year)
    if not VEHICLE_CHARS.fullmatch(label) or re.search(r"\b(?:SERIE|MOTOR|CHASIS|PATENTE|DOMINIO|INTERNO|NRO)\b|\w{13,}", label):
        return None
    if model and not VEHICLE_CHARS.fullmatch(model):
        return None
    match = BRAND.match(label)
    if not match:
        return None
    make = match[1]
    make = {"VW": "VOLKSWAGEN", "M. BENZ": "MERCEDES BENZ", "MERCEDES-BENZ": "MERCEDES BENZ"}.get(make, make)
    tail = label[match.end():].strip(" ./–-")
    model = " ".join(x for x in (tail, model if model != tail else "") if x)
    return (make, model, "", year if re.fullmatch(r"(?:19|20)\d{2}", year) else "")

def pdf_records(source, path):
    # Procesar cada línea física por separado. Ninguna columna posterior al dominio llega al resultado.
    text = subprocess.check_output(["pdftotext", "-layout", str(path), "-"]).decode()
    if source == "mendoza-bo":
        pages = text.split("\f")[85:174]
        pattern = re.compile(r"^\s*\d+\s+\S+\s+" + TYPES + r"\s+([\w][\w ./-]*?)\s+(" + PLATE + r")(?=\s|$)", re.I)
        for page in pages:
            for line in page.splitlines():
                match = pattern.match(line)
                if match:
                    yield match[2], technical(match[1])
    else:
        for line in text.splitlines():
            cells = re.split(r"\s{2,}", line.strip())
            if len(cells) >= 4 and cells[0] in {"MOTO", "AUTO", "CAMIONETA", "CAMION", "JEEP", "CASILLA RODANTE"}:
                yield cells[3], technical(cells[1], cells[2])

def fleet_records(source, path):
    if source == "bahia-ambiental":
        import openpyxl
        book = openpyxl.load_workbook(io.BytesIO(path.read_bytes()), read_only=True, data_only=True)
        rows = iter(book["Hoja1"].values)
        header = next(row for row in rows if "DOMINIO" in [clean(x) for x in row])
        domain, make, year = [list(map(clean, header)).index(k) for k in ("DOMINIO", "MARCA", "AÑO")]
        for row in rows:
            yield row[domain], technical(row[make], year=row[year])
        book.close()
    elif source == "bariloche-flota":
        from tableauhyperapi import Connection, HyperProcess, Telemetry
        with tempfile.TemporaryDirectory() as tmp, zipfile.ZipFile(path) as archive:
            db = Path(tmp, "flota.hyper")
            (element,) = [name for name in archive.namelist() if name.endswith(".hyper")]
            db.write_bytes(archive.read(element))
            params = {"use_tcp_port": "auto", "log_dir": tmp}
            with HyperProcess(Telemetry.DO_NOT_SEND_USAGE_DATA_TO_TABLEAU, parameters=params) as server, Connection(server.endpoint, db) as con:
                for plate, description, year in con.execute_list_query('SELECT "Dominio","Marca / Modelo","Modelo Año" FROM "Extract"."Extract"'):
                    yield plate, technical(description, year=year)
    else:
        ns = {"t": "urn:oasis:names:tc:opendocument:xmlns:table:1.0"}
        with zipfile.ZipFile(path) as archive:
            root = ElementTree.fromstring(archive.read("content.xml"))
        rows = ([clean(" ".join(c.itertext())) for c in r.findall("t:table-cell", ns)] for r in root.findall(".//t:table-row", ns))
        header = next(rows)
        domain, vehicle = header.index("DOMINIO"), header.index("VEHICULO")
        for row in rows:
            if len(row) > max(domain, vehicle):
                yield row[domain], technical(row[vehicle])

def build(source_dir):
    sources = {}
    for key, (name, reference, url, sha) in SOURCES.items():
        path = source_dir / key
        if not path.exists():
            with urlopen(url, timeout=30) as response:
                path.write_bytes(response.read())
        if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            raise ValueError(f"{key}: cambió el archivo original. Revisá sus columnas y fecha antes de incorporarlo.")
        observed = defaultdict(set)
        reader = pdf_records if key in {"mendoza-bo", "venado-tuerto"} else fleet_records
        for raw, row in reader(key, path):
            plate = re.sub(r"[ -]", "", clean(raw))
            if row and re.fullmatch(PLATE, plate):
                observed[plate].add(row)
        records = {p: next(iter(v)) for p, v in sorted(observed.items()) if len(v) == 1}
        if not records:
            raise ValueError(f"{key}: la fuente no produjo registros válidos")
        sources[key] = dict(nombre=name, fecha=reference, historico=True, url=url, registros=records)
        print(f"{key}: {len(records)}")
    return {"schema": 3, "fuentes": sources}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivos", type=Path, help="Directorio de descargas por ID de fuente")
    parser.add_argument("--salida", type=Path, default=OUTPUT)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        directory = args.archivos or Path(tmp)
        directory.mkdir(parents=True, exist_ok=True)
        data = build(directory)
        output = args.salida.with_suffix(".tmp")
        output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        output.replace(args.salida)
