"""Extrae exclusivamente los tres casilleros técnicos de los boletines de Misiones."""
import argparse
import hashlib
import json
import re
import subprocess
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

from importar_flota_historica_entre_rios import baseline
from importar_inventario_entre_rios import GENERIC, MAKES, PLATE

ROOT = "https://www.boletindigital.misiones.gov.ar/boletines/"
DOCUMENTS = {
    "15832": ("15832%20SUP%20%282%29.pdf", "14/03/2023", "d6c3fc879d0b208d5b915bd47f1f118f476cd2faf86ffb734532547446370df1"),
    "15471": ("15471.pdf", "14/09/2021", "1b06902e58b58db7671cc44f88161358c9e9855f3a05f67fe3bdd2e5ca103bd2"),
}
BRANDS = MAKES | {"BMW", "CITROËN", "SUBARU", "SSANGYONG", "LAND ROVER", "RENAULT", "ALFA ROMEO"}
FIELDS = {key: re.compile(r"(?:^|\s{2,})"+key+r"\s*:\s*(.*?)(?:\s{2,}|$)") for key in ("MODELO", "DOMINIO", "MARCA", "DOMINIO COLOCADO")}
DOUBT = re.compile(r"ADULTER|AP[ÓO]CRIF|GEMEL|FALS[AOI]|MELLIZ|CLONAD|NO CORRESPONDE|SUPRIMID")
def values(lines, key):
    result = set()
    for line in lines:
        match = FIELDS[key].search(line)
        if match:
            result.add(match[1].strip(" ."))
    return result

def complete_model(lines, begin, end):
    models = set()
    for pos in range(begin, end):
        line = lines[pos]
        match = FIELDS["MODELO"].search(line)
        if not match:
            continue
        left = line.index("MODELO:", match.start()) if "MODELO:" in match[0] else match.start()
        if left < 30:
            continue
        parts = [match[1].strip(" .")]
        # En los suplementos el modelo está a la derecha y puede ocupar varias
        # líneas. Sus continuaciones empiezan exactamente en la misma columna.
        for continuation in lines[pos+1:pos+4]:
            if len(continuation) <= left or continuation[left-1:left] != " ":
                break
            tail = continuation[left:]
            if not tail or tail[0].isspace() or ":" in tail or not re.fullmatch(r"[A-ZÁÉÍÓÚÜÑ0-9 /.,()+-]+", tail):
                break
            if left >= 2 and continuation[left-2:left] != "  ":
                break
            parts.append(tail.strip(" ."))
        models.add(" ".join(parts).strip())
    return models

def rows(pdf):
    doc = subprocess.check_output(["pdftotext", "-q", "-layout", str(pdf), "-"]).decode("utf-8")
    for page in doc.upper().split("\f"):
        lines = page.splitlines()
        for i, line in enumerate(lines):
            if not line.lstrip().startswith("MARCA:"):
                continue
            makes = values([line], "MARCA")
            models = complete_model(lines, max(0, i-3), min(i+4, len(lines)))
            plates = values(lines[i:i+4], "DOMINIO")
            if len(makes) != 1 or len(models) != 1 or len(plates) != 1:
                continue
            make, model, plate = makes.pop(), models.pop(), re.sub(r"[- ]", "", plates.pop())
            if (make not in BRANDS or not PLATE.fullmatch(plate) or model in GENERIC
                    or not re.fullmatch(r"[A-ZÁÉÍÓÚÜÑ0-9][A-ZÁÉÍÓÚÜÑ0-9 /.,()+-]{0,60}", model)
                    or model in {"S/D", "S/N", "CAMIONETA PICK UP", "CAMIONETA", "PICK UP", "PICK-UP", "PICKUP", "SEDAN 4 PUERTAS"}):
                continue
            # Verificamos que el documento confirme la placa colocada. Ante indicios
            # de alteración o falsedad en el registro no atribuimos el modelo.
            context = lines[max(0, i-9):i+9]
            if values(lines[i:i+6], "DOMINIO COLOCADO") not in ({"SÍ"}, {"SI"}) or DOUBT.search(" ".join(context)):
                continue
            yield plate, (make, model)

def build(directory, prior, altas_entrerrianas):
    used = baseline(prior)
    for source in altas_entrerrianas["fuentes"].values():
        used.update(source["registros"])
    observed, reports = defaultdict(set), {}
    for number, (suffix, _, sha) in DOCUMENTS.items():
        file = directory / f"m{number}.pdf"
        if not file.is_file():
            with urlopen(ROOT + suffix, timeout=45) as response:
                file.write_bytes(response.read())
        if hashlib.sha256(file.read_bytes()).hexdigest() != sha:
            raise ValueError(f"{number}: cambió la publicación")
        report = defaultdict(set)
        for plate, identity in rows(file):
            if plate not in used:
                observed[plate].add(identity)
                report[plate].add(identity)
        reports[number] = report
    sources = {}
    for number, report in reports.items():
        records = {}
        for plate in sorted(report):
            if plate in used or len(observed[plate]) != 1:
                continue
            make, model = next(iter(observed[plate]))
            records[plate] = [make, model, "", ""]
            used.add(plate)
        if records:
            suffix, date, _ = DOCUMENTS[number]
            sources[f"misiones-bo-{number}"] = {
                "nombre": f"Misiones — Boletín Oficial {number}", "fecha": date,
                "historico": True, "url": ROOT+suffix, "registros": records,
            }
    return {"schema": 3, "fuentes": sources}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directorio_pdf", type=Path)
    parser.add_argument("base_previa", type=Path)
    parser.add_argument("altas_entre_rios", type=Path)
    parser.add_argument("salida", type=Path)
    args = parser.parse_args()
    args.directorio_pdf.mkdir(parents=True, exist_ok=True)
    result = build(args.directorio_pdf, args.base_previa, json.loads(args.altas_entre_rios.read_text()))
    args.salida.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf-8")
