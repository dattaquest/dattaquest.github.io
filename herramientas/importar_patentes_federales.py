"""Extrae únicamente patente, marca y modelo de los cuatro anexos del plan nacional de 2021.

Requiere PyMuPDF y pdftotext (Poppler). Ejemplo: python herramientas/importar_patentes_federales.py
"""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re
import tempfile
import subprocess
from urllib.request import Request, urlopen

import pymupdf

OUTPUT = Path(__file__).resolve().parents[1] / "otros-servicios/informacion-patentes/data/vehiculos-federales.json"
DISPOSITION = "https://www.argentina.gob.ar/normativa/349082_disp2-{}_pdf/archivo"
INFOLEG = "https://servicios.infoleg.gob.ar/infolegInternet/anexos/345000-349999/349082/disp2-{}.pdf"
SOURCES = (
    (2, "gna", "Gendarmería Nacional", "035cb41746ad54b67da0342e49911a4b7a6c6c12b9e4794540714975c0d22684"),
    (3, "pfa", "Policía Federal Argentina", "db8c93e521efa05016663c9e9deb4acd7d8b42aa9bef0bb6c5051735fdd19d44"),
    (4, "pna", "Prefectura Naval Argentina", "943d4f8eaf6f7deca986a4fb0b449f5e91fec5a5ec328461a8c23dd0700ba6ee"),
    (5, "psa", "Policía de Seguridad Aeroportuaria", "0c902c1b1ce1a064b0cd3885a01cbefacc2d2b9f297f15c5ddd6ffbb3d0e3444"),
)
BRANDS = set("""ACURA|AGRALE|ALFA ROMEO|APPIA|APRILIA|AUDI|BAJAJ|BETA|BMW|BRAVA|BYD|
CERRO|CHERY|CHEVROLET|CHRYSLER|CITROEN|CORVEN|DACIA|DAELIM|DAEWOO|DAIHATSU|DODGE|
FIAT|FORD|FOTON|GARELLI|GEELY|GILERA|GMC|GUERRERO|HARLEY DAVIDSON|HERO|HONDA|HUMMER|
HYUNDAI|IKA|IMSA|ISUZU|IVECO|JAGUAR|JAWA|JEEP|JIANSHE|JINCHENG|KAWASAKI|KEEWAY|KELLER|
KIA|KTM|KYMCO|LADA|LAND ROVER|LEGNANO|LEXUS|LIFAN|MACK|MASERATI|MAVERICK|MAZDA|
MERCEDES BENZ|MINI|MITSUBISHI|MONDIAL|MOTOMEL|NISSAN|OPEL|PEUGEOT|POLARIS|PORSCHE|RAM|
RENAULT|ROVER|SCANIA|SEAT|SIAM|SMART|SSANGYONG|SUBARU|SUZUKI|TOYOTA|TRIUMPH|VESPA|
VOLKSWAGEN|VOLVO|YAMAHA|ZANELLA""".replace("\n", "").split("|"))
ALIASES = {"VW":"VOLKSWAGEN", "V-W":"VOLKSWAGEN", "M-BENZ":"MERCEDES BENZ",
           "M. BENZ":"MERCEDES BENZ", "M.BENZ":"MERCEDES BENZ", "M BENZ":"MERCEDES BENZ",
           "MERCEDES-BENZ":"MERCEDES BENZ", "HARLEY-DAVIDSON":"HARLEY DAVIDSON", "CITROËN":"CITROEN"}
PLATE = re.compile(r"(?:[A-Z]{3}\d{3}|\d{3}[A-Z]{3}|A[A-E]\d{3}[A-Z]{2}|A\d{3}[A-Z]{3})")
MODEL = re.compile(r"[A-ZÁÉÍÓÚÜÑ0-9][A-ZÁÉÍÓÚÜÑ0-9 ()+.,/–-]{0,59}")
REMARK = re.compile(r"\b(?:SIN|NO|IGNORA|DESCONOCID[OA]|DESCONOCE|DOMINIO|PATENTE|MOTOR|CHASIS|ILEGIBLE|ADULTERAD[OA]|APÓCRIF[OA]|ARGENTINA|PARAGUAY|CHILE|BRASIL|URUGUAY|BOLIVIA)\b|\w{14,}|\d{7,}")
MISSING = {"-", "S/M", "S/D", "S/N", "SD", "S/DATOS", "N/N", "N/D", "NN", "N/A", "S\u00a0D"}

def clean(value):
    return " ".join((value or "").upper().split())

def normalize(cells):
    plate, brand, model = map(clean, cells)
    plate = re.sub(r"[ -]", "", plate.removeprefix("DOMINIO "))
    brand = brand.rstrip(".,")
    brand = ALIASES.get(brand, brand)
    if not PLATE.fullmatch(plate) or brand not in BRANDS:
        return None
    year = ""
    match = re.fullmatch(r"(.+?)\s*[,(-]?\s*AÑO\s*[:.-]?\s*((?:19|20)\d{2})\)?", model)
    if match:
        model, year = match[1].strip(" ,-("), match[2]
    model = re.split(r"\bCOLOR\b", model, maxsplit=1)[0].strip(" ,-")
    if model in MISSING or not MODEL.fullmatch(model) or REMARK.search(model):
        model = ""
    return plate, (brand, model, "", year)

# El formulario no identifica el país en una columna separada. Las series
# argentinas anteriores a 2016 pueden coincidir con matrículas extranjeras.
FOREIGN = re.compile(r"\b(?:PARAGUA\w*|BRASIL\w*|BOLIVI\w*|CHILEN\w*|CHILE|URUGUA\w*|EXTRANJ\w*|PERÚ|PERUAN\w*|COLOMBI\w*|PY|PRY|URY|BRA|CHL|BOL)\b")
QUESTIONED = re.compile(r"AP[ÓO]CRIF|ADULTER|MELLIZ|GEMEL|FALS[AOI]|CLONAD|SUPRIMID|SUPRESI[ÓO]N|NO (?:SE )?CORRESPONDE|PATENTE COLOCADA|NUMERACI[ÓO]N (?:DUDOSA|ALTERADA)")
BORDER = re.compile(r"FR[OI]NTER|ADUANA|PUENTE INTERNACIONAL|PASO INTERNACIONAL|PASO DE LOS LIBRES|CLORINDA|PUERTO IGUAZ[UÚ]|BERNARDO DE IRIGOYEN|SALVADOR MAZZA|LA QUIACA|POSADAS|CONCORDIA|COL[ÓO]N|GUALEGUAYCH[ÚU]|SANTO TOM[ÉE]|MONTE CASEROS|PASO DE LA PATRIA|AYOLAS|ENCARNACI[ÓO]N|FALC[ÓO]N")
BORDER_PROVINCES = {"SALTA", "JUJUY", "FORMOSA", "CHACO", "CORRIENTES", "MISIONES", "ENTRE RIOS", "ENTRE RÍOS"}

def admissible(row, indices):
    plate = clean(row[indices[0]])
    identity = " ".join(clean(value) for value in row[:7])
    if FOREIGN.search(identity) or QUESTIONED.search(identity):
        return False
    compact = re.sub(r"[ -]", "", plate.removeprefix("DOMINIO "))
    if len(compact) == 6:
        location = " ".join(clean(value) for value in row[7:10])
        province = clean(row[9])
        if BORDER.search(location) or province in BORDER_PROVINCES:
            return False
    return True

INLAND_LOCATIONS = {
    "BUENOS AIRES", "C.A.B.A.", "CABA", "CAPITAL FEDERAL", "CIUDAD AUTÓNOMA DE BUENOS AIRES",
    "CIUDAD AUTONOMA DE BUENOS AIRES", "CATAMARCA", "CHUBUT", "CÓRDOBA", "CORDOBA",
    "LA PAMPA", "LA RIOJA", "MENDOZA", "NEUQUÉN", "NEUQUEN", "RÍO NEGRO", "RIO NEGRO",
    "SAN JUAN", "SAN LUIS", "SANTA CRUZ", "SANTA FE", "SANTIAGO DEL ESTERO",
    "TIERRA DEL FUEGO", "TUCUMÁN", "TUCUMAN",
}

def corroborate_legacy_plates(path):
    # En algunas filas de pie de página la firma electrónica se superpone a
    # la provincia en la capa de texto. Confirmamos provincia Y patente en la
    # misma fila de una segunda extracción, y omitimos los casos sin lectura.
    layout = subprocess.check_output(["pdftotext", "-layout", str(path), "-"]).decode()
    allowed = set()
    for line in layout.splitlines():
        cells = [clean(cell) for cell in re.split(r"\s{2,}", line.strip())]
        if len(cells) < 4 or cells[-2] not in INLAND_LOCATIONS:
            continue
        for cell in cells[:-2]:
            plate = re.sub(r"[ -]", "", cell.removeprefix("DOMINIO "))
            if len(plate) == 6 and PLATE.fullmatch(plate):
                allowed.add(plate)
    return allowed

def read_rows(path, number):
    with pymupdf.open(path) as document:
        for page_number, page in enumerate(document):
            for table in page.find_tables().tables:
                rows = table.extract()
                header = [clean(v) for v in rows[0]]
                if all(key in header for key in ("DOMINIO", "MARCA", "MODELO")):
                    indices = [header.index(key) for key in ("DOMINIO", "MARCA", "MODELO")]
                    rows = rows[1:]
                elif number == 4 and 0 < page_number < 19 and table.col_count == 11:
                    # Este anexo continúa la tabla de 11 columnas sin repetir su cabecera.
                    indices = [4, 2, 3]
                else:
                    continue
                for row in rows:
                    if len(row) >= 10 and admissible(row, indices):
                        yield [row[index] for index in indices]

def download(number, sha, path):
    if not path.exists():
        for template in (DISPOSITION, INFOLEG):
            try:
                request = Request(template.format(number), headers={"User-Agent":"Mozilla/5.0"})
                with urlopen(request, timeout=40) as response:
                    content = response.read()
                if hashlib.sha256(content).hexdigest() == sha:
                    path.write_bytes(content)
                    break
            except OSError:
                continue
    if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != sha:
        raise ValueError(f"Anexo {number}: verificá la disponibilidad y la edición de la fuente.")

def build(directory):
    sources = {}
    versions = defaultdict(set)
    for number, code, name, sha in SOURCES:
        path = directory / f"anexo-{number}.pdf"
        download(number, sha, path)
        legacy_plates = corroborate_legacy_plates(path)
        entries = defaultdict(set)
        for cells in read_rows(path, number):
            record = normalize(cells)
            if record:
                plate, vehicle = record
                if len(plate) == 6 and plate not in legacy_plates:
                    continue
                entries[plate].add(vehicle)
                versions[plate].add(vehicle)
        sources[f"federal-{code}-2021"] = dict(
            nombre=f"Ministerio de Seguridad — {name}", fecha="22/04/2021", historico=True,
            url=(INFOLEG if number == 4 else DISPOSITION).format(number),
            registros={plate: next(iter(values)) for plate, values in sorted(entries.items()) if len(values) == 1})
        if not sources[f"federal-{code}-2021"]["registros"]:
            raise ValueError(f"El anexo {number} no produjo registros técnicos.")
    # Si los anexos discrepan, se omite la matrícula en todo el conjunto.
    for source in sources.values():
        source["registros"] = {p: value for p, value in source["registros"].items() if len(versions[p]) == 1}
    return {"schema": 3, "fuentes": sources}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivos", type=Path, help="Carpeta para los PDF oficiales")
    parser.add_argument("--salida", type=Path, default=OUTPUT)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        directory = args.archivos or Path(tmp)
        directory.mkdir(parents=True, exist_ok=True)
        data = build(directory)
        out = args.salida.with_suffix(".tmp")
        out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        out.replace(args.salida)
        for source in data["fuentes"].values():
            print(source["nombre"], len(source["registros"]))
