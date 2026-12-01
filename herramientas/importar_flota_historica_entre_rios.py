"""Genera las altas sobre la base previa con los anexos provinciales y Poppler."""
import argparse
import hashlib
import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen
from xml.etree import ElementTree

from importar_inventario_entre_rios import BASE, GENERIC, MAKES, PLATE, REPORTS, rows as previous_rows

# Huella PDF y límites X de los campos marca, modelo y dominio. Las posiciones
# cambian entre ejercicios. La columna a la derecha del dominio es «Dom Ant.».
EDITIONS = {
    2025: ("e414676492df0cbf4a0be45f9f79873733bd23a6cb8b5cb8be407dbb079d5abd", (303, 378, 527, 563)),
    2022: ("3c5a05f4df83e99f0d9d0ec505cd6ce004b955d908535b80758e5faadb4d5ece", (297, 372, 520, 557)),
    2021: ("ef8efe1fcec2d3b78c7d0bbb71dcaee6c8e5052737949252a4c8a57d9cf05ad8", (283, 361, 461, 495)),
    2020: ("7971da2a3a591132cfe11425585199147453b4a57e457c7bc42fae008dd5d969", (294, 349, 478, 508)),
    2019: ("2efdda65bd47746ffcd64e24ac6d185c6e2f090e72f516809a5fb25faa777d2d", (298, 353, 484, 515)),
}
PRIOR_FILES = ("transporte-escolar", "vehiculos-ampliados", "vehiculos-arba", "vehiculos-consultados",
               "vehiculos-entrerrianos", "vehiculos-federales", "vehiculos-regionales")
def url(year):
    name = "AnexoVehiculos" if year >= 2024 else "AnexoVehiculo"
    return f"{BASE}anio{year}/Anexo/Vehiculos/{name}.pdf"

def verified_pdf(directory, year, checksum):
    path = directory / f"er{str(year)[2:]}.pdf"
    if not path.exists():
        with urlopen(url(year), timeout=45) as response:
            path.write_bytes(response.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != checksum:
        raise ValueError(f"{year}: cambió el documento, revisar encabezados y coordenadas")
    return path

def baseline(directory):
    used = set()
    for name in PRIOR_FILES:
        data = json.loads((directory / f"{name}.json").read_text(encoding="utf-8"))
        used.update(data.get("registros", {}))
        if isinstance(data.get("fuentes"), dict):
            for source in data["fuentes"].values():
                used.update(source["registros"])
    return used

def source_rows(path, limits):
    make_x, model_x, plate_x, end_x = limits
    xml = subprocess.check_output(["pdftotext", "-q", "-bbox", str(path), "-"])
    for page in ElementTree.fromstring(xml).findall(".//{*}page"):
        words = [(float(w.get("xMin")), float(w.get("yMin")), w.text or "")
                 for w in page.findall(".//{*}word")]
        if not any(word == "PATENTAMIENTO" for _, _, word in words):
            continue
        lines = defaultdict(list)
        for x, y, word in words:
            if make_x <= x < end_x:
                lines[int(y)].append((x, y, word))
        for x, y, plate in words:
            if not (plate_x <= x < plate_x + 2 and PLATE.fullmatch(plate)):
                continue
            # El motor de PDF sitúa a distintas alturas textos de una misma fila.
            # Las filas están separadas por más de 6 puntos en las cinco ediciones.
            line = sorted((xx, w) for n in range(int(y)-1, int(y)+2)
                          for xx, yy, w in lines[n] if abs(y-yy) <= 1.05)
            def cell(left, right):
                return " ".join(w for xx, w in line if left <= xx < right).strip().upper()
            if cell(plate_x, end_x) != plate:
                continue
            make, model = cell(make_x, model_x), cell(model_x, plate_x)
            if make not in MAKES:
                continue
            if model in GENERIC or re.fullmatch(r"DE [\d.]+CC A [\d.]+CC", model):
                model = ""
            yield plate, (make, model)

def build(inputs, directory):
    current = baseline(directory)
    observations, reports = defaultdict(set), {}
    # Evita reintroducir descartes de los dos anexos incluidos en la base previa.
    for year, (_, checksum) in REPORTS.items():
        for plate, identity in previous_rows(verified_pdf(inputs, year, checksum)):
            if plate not in current:
                observations[plate].add(identity)
    for year, (checksum, limits) in EDITIONS.items():
        report = defaultdict(set)
        for plate, identity in source_rows(verified_pdf(inputs, year, checksum), limits):
            if plate not in current:
                report[plate].add(identity)
                observations[plate].add(identity)
        reports[year] = report
    # La marca y el modelo deben ser compatibles en todos los anexos. Se usa la
    # edición más reciente que consigna ambos datos. «Año» es de patentamiento.
    conflicts = {plate for plate, rows in observations.items()
                 if len({b for b, _ in rows}) > 1 or len({m for _, m in rows if m}) > 1}
    sources, chosen = {}, set()
    for year, report in reports.items():
        records = {}
        for plate, rows in sorted(report.items()):
            if plate in conflicts or plate in chosen:
                continue
            complete = [(make, model) for make, model in rows if model]
            if not complete:
                continue
            (identity,) = complete
            records[plate] = [*identity, "", ""]
            chosen.add(plate)
        if records:
            sources[f"entre-rios-altas-{year}"] = {
                "nombre": f"Entre Ríos — Contaduría General, cuenta {year}",
                "fecha": f"31/12/{year}", "historico": True, "url": url(year), "registros": records}
    print(f"Base: {len(current)} | Altas: {len(chosen)} | Dominios incompatibles omitidos fuera de base: {len(conflicts)}")
    return {"schema": 3, "fuentes": sources}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directorio_pdf", type=Path)
    parser.add_argument("base_previa", type=Path)
    parser.add_argument("salida", type=Path)
    args = parser.parse_args()
    args.directorio_pdf.mkdir(parents=True, exist_ok=True)
    result = build(args.directorio_pdf, args.base_previa)
    args.salida.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
