"""Extrae los dominios de los anexos provinciales con pdftotext (Poppler)."""
import argparse
import hashlib
import json
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen
from xml.etree import ElementTree

BASE = "https://www.entrerios.gov.ar/contaduria/"
REPORTS = {
    2024: ("anio2024/Anexo/Vehiculos/AnexoVehiculos.pdf", "4f9a32dba2a8addb1f579efb4100c2239bdd2b99304f16479a783fb4059da0a0"),
    2023: ("anio2023/Anexo/Vehiculos/AnexoVehiculo.pdf", "3ab58a93a803f8872f48749d0f4adbc41dba51799203cef55469d84036723792"),
}
PLATE = re.compile(r"[A-Z]{3}\d{3}|[A-Z]{2}\d{3}[A-Z]{2}|[A-Z]\d{3}[A-Z]{3}|\d{3}[A-Z]{3}")
# La columna de marca contiene también clases presupuestarias como AUTOMOVILES.
MAKES = set("""AGRALE|ASIA|AUDI|BENELLI|CHEVROLET|CHRYSLER|CITROEN|COMAR|CORVEN|DAIHATSU|DECAROLI|DODGE|FIAT|FORD|GILERA|GUERRERO|HELVETICA|HERMANN|HONDA|HYUNDAI|IKA|IRON XCMG|ISUZU|IVECO|JEEP|KIA|LAMBERT|LIFAN|MANCINI|MAZDA|MERCEDES BENZ|MITSUBISHI|MONDIAL|MONTENEGRO|MOTOMEL|NISSAN|PATRONELLI|PETINARI|PEUGEOT|PIERCE ARROW PUMPER|RAMBLER|RASTROJERO|RENAULT|SCANIA|SUZUKI|TOYOTA|VOLKSWAGEN|VOLVO|VOLVO/MARCOPOLO|YAMAHA|ZANELLA""".split("|"))
GENERIC = {"NO ESPECIFICA", "NO ESPECIFICADO", "SIN MODELO", "S/M", "SIN DATOS", "PICK-UP",
           "CAMIONETA", "CAMION", "AUTOMOVIL", "OMNIBUS", "UTILITARIO", "ACOPLADO"}

def rows(path):
    xml = subprocess.check_output(["pdftotext", "-q", "-bbox", str(path), "-"])
    for page in ElementTree.fromstring(xml).findall(".//{*}page"):
        words = [(float(w.get("xMin")), round(float(w.get("yMin")), 1), w.text or "")
                 for w in page.findall(".//{*}word")]
        if not {"PATENTAMIENTO", "ANALÍTICO"} <= {word for _, _, word in words}:
            continue
        lines = defaultdict(list)
        for x, y, word in words:
            # Límites en puntos de los dos PDF contrastados. Excluyen dominio anterior,
            # partida, año de patentamiento, Nº motor, Nº chasis y repartición.
            if y >= 119 and 304 <= x < 560:
                lines[y].append((x, word))
        for line in lines.values():
            line.sort()
            def cell(left, right):
                return " ".join(word for x, word in line if left <= x < right).strip().upper()
            plate = cell(525, 560)
            make = cell(304, 378)
            if not PLATE.fullmatch(plate) or make not in MAKES:
                continue
            model = cell(378, 525)
            if model in GENERIC or re.fullmatch(r"DE [\d.]+CC A [\d.]+CC", model):
                model = ""
            yield plate, (make, model)

def build(directory):
    reports = {}
    observed = defaultdict(set)
    for year, (suffix, sha) in REPORTS.items():
        path = directory / f"er{str(year)[2:]}.pdf"
        if not path.is_file():
            with urlopen(BASE + suffix, timeout=45) as response:
                path.write_bytes(response.read())
        if hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            raise ValueError(f"{year}: cambió el PDF. Verificar la fecha y posiciones de las columnas.")
        report = defaultdict(set)
        for plate, identity in rows(path):
            report[plate].add(identity)
            observed[plate].add(identity)
        if not report:
            raise ValueError(f"{year}: no se encontraron vehículos")
        reports[year] = report

    # Si los dos ejercicios identifican el mismo dominio mostramos una sola ficha.
    # Se omiten modelos o marcas incompatibles, incluidos los que difieren entre ejercicios.
    ambiguous = {plate for plate, identities in observed.items()
                 if len({make for make, _ in identities}) > 1 or len({model for _, model in identities if model}) > 1}
    used = set()
    sources = {}
    for year, report in reports.items():
        records = {}
        for plate, identities in sorted(report.items()):
            if plate in used or plate in ambiguous:
                continue
            make, model = max(identities, key=lambda identity: len(identity[1]))
            records[plate] = [make, model, "", ""]
            used.add(plate)
        sources[f"entre-rios-flota-{year}"] = {
            "nombre": f"Entre Ríos — Contaduría General, cuenta {year}",
            "fecha": f"Ejercicio {year}; detalle rotulado 31/12/2023",
            "url": BASE + REPORTS[year][0],
            "historico": True,
            "registros": records,
        }
    print(f"Dominios con identificaciones incompatibles excluidos: {len(ambiguous)}", file=sys.stderr)
    return {"schema": 3, "fuentes": sources}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directorio_pdf", type=Path)
    parser.add_argument("salida", type=Path)
    args = parser.parse_args()
    args.directorio_pdf.mkdir(parents=True, exist_ok=True)
    data = build(args.directorio_pdf)
    args.salida.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
