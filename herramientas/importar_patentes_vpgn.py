"""Extrae dominio, marca y modelo del listado público nacional de VPGN de ENARGAS."""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path
from urllib.request import urlopen


URL = "https://www.enargas.gov.ar/secciones/gas-natural-comprimido/listado_vpgn_habilitados.pdf"
SHA256 = "96cddebd3f0ee987f95666e5744717b7a6206981e90c7500a6f76c9f7f16a425"
PLATE = r"(?:[A-Z]{2}[0-9]{3}[A-Z]{2}|[A-Z]{3}[0-9]{3})"
FIND_PLATE = re.compile(r"\b" + PLATE + r"\b")
# La tabla publica marca, modelo, VIN, dominio, oblea y vigencia. Se usan los
# límites de las columnas para excluir filas sin dominio y no invertir campos.
ROW = re.compile(
    r"^\s*(?P<make>AGRALE|FOTON|IVECO|KING LONG|SCANIA|YUTONG)\s{2,}"
    r"(?P<model>[A-Za-z0-9][A-Za-z0-9 ./×*+-]{0,70}?)\s+"
    r"[A-Za-z0-9]{15,18}\s+(?P<plate>" + PLATE + r")\s+\d{6,8}/\d{2}\b"
)


def build(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Cambió la publicación de ENARGAS. Revisá formato, marcas y edición.")
    content = subprocess.check_output(["pdftotext", "-layout", str(path), "-"]).decode()
    records = {}
    for line in content.splitlines():
        if not FIND_PLATE.search(line):
            continue
        row = ROW.match(line)
        if not row:
            raise ValueError("Hay una fila con dominio que requiere revisar las columnas.")
        make, model, plate = row.groups()
        record = [make, " ".join(model.split()), "", ""]
        if plate in records and records[plate] != record:
            raise ValueError(f"ENARGAS publica más de una descripción para {plate}")
        records[plate] = record
    if not records:
        raise ValueError("Sin dominios en la tabla VPGN")
    source = {
        "nombre": "ENARGAS — Vehículos pesados a gas natural",
        "fecha": "Documento del 18/03/2026",
        "historico": True,
        "url": URL,
        "registros": dict(sorted(records.items())),
    }
    return {"schema": 3, "fuentes": {"enargas-vpgn": source}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivo", type=Path, help="PDF original de ENARGAS (opcional)")
    parser.add_argument("--salida", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        path = args.archivo
        if not path:
            path = Path(tmp) / "vpgn.pdf"
            with urlopen(URL, timeout=40) as response:
                path.write_bytes(response.read())
        data = build(path)
        output = args.salida.with_suffix(".tmp")
        output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        output.replace(args.salida)
