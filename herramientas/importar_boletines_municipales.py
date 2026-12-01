"""Extrae fichas técnicas de publicaciones municipales y provinciales de Argentina."""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen


SOURCES = {
    "chaco-bo-2026": (
        "Provincia del Chaco — Boletín Oficial 11.366",
        "20/03/2026",
        "https://chaco.gov.ar/uploads/boletines/20-03-26-11366-69bd4b1380f57545784997.pdf",
        "830b1092d66c0d70c9165474f8fbe2d02bc8a700e18243e3195025c95a63acd8",
    ),
    "salta-bo-2025": (
        "Municipalidad de Salta — Boletín Oficial 2.698",
        "06/05/2025",
        "https://municipalidadsalta.gob.ar/wp-content/uploads/2025/05/BOLETIN-No-2.698-Fecha-de-Edicion-Martes-06-Mayo-2025-EDICION-ESPECIAL-CON-FIRMA-DIGITAL.pdf",
        "c1faf3d51d41cdd5fdbc271f35e359f8f95f7a27de27177e4de752cd9410d6e8",
    ),
    "general-pueyrredon-2014": (
        "Municipalidad de General Pueyrredón — Boletín Oficial bonaerense",
        "28/04/2014",
        "https://boletinoficial.gba.gob.ar/secciones/4287/ver",
        "4c05d4cc11c6f76e5eaddd7d12f1860604efefb00aa8a8593fd4f3e79c644448",
    ),
    "san-antonio-de-areco-2023": (
        "Municipalidad de San Antonio de Areco — Boletín Oficial 417",
        "Mayo de 2023",
        "https://areco.ar/wp-content/uploads/2023/05/Boletin-Oficial-N%C2%B0417-2023.pdf",
        "d983ef8168167df3e04dc110e4db92631e5869dae091029a6a7f406f9f02a288",
    ),
}
CAR = re.compile(r"[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}")
BIKE = re.compile(r"\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{3}")
BRANDS = (
    "MERCEDES BENZ", "M. BENZ", "M.BENZ", "ALFA ROMEO", "VOLKSWAGEN", "VW",
    "RENAULT", "PEUGEOT", "FORD", "FIAT", "DODGE", "DAIHATSU", "CITROEN", "CITRÖEN",
    "CITROËN", "HYUNDAI", "MITSUBISHI", "TOYOTA", "NISSAN", "CHEVROLET", "HONDA",
    "BMW", "CHRYSLER", "DAEWOO", "SUZUKI", "IKA", "LADA", "KIA", "SEAT", "SUBARU",
    "AUDI", "MAZDA", "OPEL", "JEEP", "ROVER", "ISUZU", "VOLVO", "IVECO", "GMC",
)
CANONICAL = {"M. BENZ": "MERCEDES BENZ", "M.BENZ": "MERCEDES BENZ", "VW": "VOLKSWAGEN",
             "CITRÖEN": "CITROEN", "CITROËN": "CITROEN"}
TYPE_OR_CAPACITY = re.compile(r"PICK[ -]?UP|SCOOTER|SED[AÁ]N|\d+\s*CC")
# Sólo segmentos íntegros con una marca literal, un modelo y un único dominio argentino.
MDP_RECORD = re.compile(
    r"(?P<make>" + "|".join(re.escape(brand) for brand in BRANDS) + r") "
    r"(?P<model>[A-Z0-9][A-Z0-9 .()+/-]{0,37}?)(?:,\s*|\s+)"
    r"(?P<plate>[A-Z]{3}[ -]?\d{3})"
)


def mdp_records(pdf):
    text = subprocess.check_output(["pdftotext", "-raw", str(pdf), "-"]).decode()
    # El Boletín imprime matrículas de motos invertidas en otra sección. Acotamos
    # el recorte a la nómina de autos, sin reinterpretar los dominios.
    first = "FIAT 147, B 1959176;"
    last = "TOYOTA HILUX SDW 474; PEUGEOT 306 DDF 643; FIAT DUNA S/D;"
    section = text[text.index(first):]
    section = section[:section.index(last) + len(last)]
    lines = [line.strip() for line in section.splitlines() if line.strip() and not
             line.strip().startswith(("PÁGINA ", "LA PLATA, LUNES ", "PROVINCIA DE BUENOS AIRES |"))]
    # El PDF separa palabras de fin de renglón con un guion discrecional impreso.
    section = re.sub(r"(?<=[A-Za-zÁÉÍÓÚ])-\n(?=[A-Za-zÁÉÍÓÚ])", "", "\n".join(lines))
    for entry in section.replace("\n", " ").upper().split(";"):
        match = MDP_RECORD.fullmatch(" ".join(entry.split()).strip())
        if not match:
            continue
        model = match["model"].strip()
        if re.search(r"\b(?:MOTOR|CHASIS|DOMINIO|PATENTE|S/D|S/P)\b|[A-Z]{3}[ -]?\d{3}\b|\d{5}|[A-Z0-9]{11,}", model):
            continue
        make = CANONICAL.get(match["make"], match["make"])
        if TYPE_OR_CAPACITY.fullmatch(model):
            model = ""
        yield re.sub(r"[ -]", "", match["plate"]), (make, model, "", "")


def areco_records(pdf):
    text = subprocess.check_output(["pdftotext", "-f", "68", "-l", "80", "-layout", str(pdf), "-"]).decode()
    wanted = CAR
    for line in text.splitlines():
        if "Modelo/Cilindrada" in line:
            wanted = BIKE
        cells = re.split(r"\s{2,}", line.strip())
        if len(cells) < 4 or not cells[0].isdigit():
            continue
        make, model, raw = (s.upper() for s in cells[1:4])
        plate = re.sub(r"[ -]", "", raw)
        if not wanted.fullmatch(plate):
            continue
        if not re.fullmatch(r"[A-Z][A-Z .-]{0,30}", make) or not re.fullmatch(r"[A-Z0-9][A-Z0-9 .+/-]{0,30}", model):
            continue
        if model in {"S/D", "S/M", "S/N", "S/PATTE"} or make in {"SCOOTER", "CICLOMOTOR"}:
            continue
        # El anexo de motos comparte una columna para modelo y cilindrada.
        if TYPE_OR_CAPACITY.fullmatch(model) or (wanted is BIKE and model.isdigit()):
            model = ""
        yield plate, (CANONICAL.get(make, make), model, "", "")


def chaco_records(pdf):
    text = subprocess.check_output(["pdftotext", "-layout", str(pdf), "-"]).decode()
    section = " ".join(text.split("BIENES A SUBASTAR:", 1)[1].split("PRECIO DE VENTA:", 1)[0].split())
    for row in re.split(r"\d+\)\s*MARCA\s*:", section)[1:]:
        description = re.match(r"\s*([A-Z ]+) MODELO: ([A-Z0-9 ,./+-]+?) TIPO:", row)
        year = re.search(r"\bAÑO: (\d{4})\b", row)
        plate = re.search(r"\bDOMINIO: ([A-Z0-9]+)\b", row)
        if not (description and year and plate and CAR.fullmatch(plate[1])):
            continue
        make, label = description.groups()
        # Identificar sólo las familias que aparecen literalmente en el Boletín.
        family = re.match(r"(NUEVA RANGER|BERLINGO MULTISPACE|RANGER|KANGOO|FOCUSEXE|HILUX|ETIOS|FRONTIER|DUCATO|SPRINTER) (.+)", label)
        model, version = family.groups() if family else (label, "")
        yield plate[1], (make, model, version, year[1])


def salta_records(pdf):
    from xml.etree import ElementTree
    xml = subprocess.check_output(["pdftotext", "-f", "4", "-l", "13", "-bbox", str(pdf), "-"])
    pages = ElementTree.fromstring(xml).findall(".//{*}page")
    motorcycle_makes = {"APPIA", "BETA", "BRAVA", "CERRO", "CORVEN", "GILERA", "GUERRERO",
                        "HONDA", "KELLER", "MONDIAL", "MOTOMEL", "YAMAHA", "ZANELLA", "SUZUKI"}
    for index, page in enumerate(pages):
        # La primera página es el anexo de autos. Las otras nueve son de motos.
        # Las columnas de orden, marca, modelo y dominio mantienen su posición en
        # ambos anexos. El último folio también contiene un segundo aviso sin tabla.
        words = [(elm.text or "", float(elm.attrib["xMin"]), float(elm.attrib["yMin"]))
                 for elm in page.findall(".//{*}word")]
        anchors = [y for token, x, y in words if 43 < x < 64 and token.isdigit()]
        for token, x, y in words:
            if not 278 < x < 306 or not (CAR if index == 0 else BIKE).fullmatch(token):
                continue
            if not any(abs(a - y) < 1 for a in anchors):
                continue
            # Al plegarse una celda, ambas líneas quedan a +/- 6,4 pt del centro.
            # La separación mínima de dos filas es 18,5 pt.
            near = sorted((round(yy, 1), xx, val) for val, xx, yy in words if abs(yy-y) <= 7.2)
            make = " ".join(val for _, xx, val in near if 145 <= xx < 212)
            model = " ".join(val for _, xx, val in near if 213 <= xx < 278)
            if make == "VOLKSWAGE N":
                make = "VOLKSWAGEN"
            if make not in (set(BRANDS) if index == 0 else motorcycle_makes):
                continue
            if not re.fullmatch(r"[A-Z0-9][A-Z0-9 .+/-]{0,30}", model) or model in {"S/D", "S/N", "S/M"}:
                continue
            yield token, (make, model, "", "")


def generate(directory):
    result = {}
    extractors = {
        "general-pueyrredon-2014": mdp_records, "san-antonio-de-areco-2023": areco_records,
        "chaco-bo-2026": chaco_records, "salta-bo-2025": salta_records,
    }
    for key, (name, date, url, checksum) in SOURCES.items():
        path = directory / (key + ".pdf")
        if not path.exists():
            with urlopen(url, timeout=45) as response:
                path.write_bytes(response.read())
        if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
            raise ValueError(f"El original de {key} cambió; revisá la estructura del Boletín.")
        observed = defaultdict(set)
        for plate, entry in extractors[key](path):
            observed[plate].add(entry)
        records = {k: next(iter(v)) for k, v in sorted(observed.items()) if len(v) == 1}
        if not records:
            raise ValueError(f"Sin registros técnicos para {key}")
        result[key] = dict(nombre=name, fecha=date, historico=True, url=url, registros=records)
    return {"schema": 3, "fuentes": result}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivos", type=Path, help="Directorio de publicaciones originales")
    parser.add_argument("--salida", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        directory = args.archivos or Path(tmp)
        directory.mkdir(parents=True, exist_ok=True)
        data = generate(directory)
        output = args.salida.with_suffix(".tmp")
        output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        output.replace(args.salida)
