"""Extrae exclusivamente los campos técnicos del listado público de ARBA."""
import argparse
import csv
import hashlib
import io
import json
import re
from pathlib import Path
from urllib.request import urlopen


URL = "https://www.arba.gov.ar/archivos/temp/AutosARetener_20261127.csv"
SHA256 = "f8c36e10dcef6841edd6019476fe636b226fea04fc2755e3bd4aad5a83bf64d4"
OLDER_URL = "https://www.arba.gov.ar/archivos/temp/AutosARetener_20261016.csv"
OLDER_SHA256 = "be347adffa6d371a64281514af1afcfbe666365081a7937dac0371208e8ea43a"
PLATE = re.compile(r"[A-Z]{2}\d{3}[A-Z]{2}|[A-Z]{3}\d{3}")
MAKES = (
    "MERCEDES BENZ", "VOLKSWAGEN", "TOYOTA", "FORD", "NISSAN", "RENAULT", "RAM",
    "IVECO", "CHEVROLET", "JEEP", "PEUGEOT", "BMW", "CITROEN", "FIAT", "DS", "SCANIA",
    "AGRALE", "HONDA", "MINI", "DFM", "AUDI", "KIA", "HYUNDAI", "FOTON", "VOLVO",
    "SUBARU", "MITSUBISHI", "PORSCHE", "ISUZU",
)
# Se conserva el nombre compuesto del modelo. En los casos restantes se publica
# toda la denominación literal como modelo, sin adivinar el límite de versión.
MODEL_FAMILIES = {
    "CHEVROLET": ("S10",),
    "CITROEN": ("C5 AIRCROSS", "JUMPER"),
    "DS": ("DS 7 CROSSBACK", "DS 7", "DS 9"),
    "FIAT": ("DUCATO", "TORO"),
    "FORD": ("BRONCO SPORT", "F-150", "KUGA", "MAVERICK", "MONDEO", "NUEVA RANGER", "RANGER", "TERRITORY", "TRANSIT"),
    "HONDA": ("CR-V", "PILOT"),
    "HYUNDAI": ("STARIA",),
    "JEEP": ("COMMANDER", "COMPASS", "RENEGADE", "WRANGLER"),
    "KIA": ("CARNIVAL",),
    "MINI": ("COUNTRYMAN",),
    "MITSUBISHI": ("L200",),
    "NISSAN": ("FRONTIER",),
    "PEUGEOT": ("3008", "5008", "EXPERT"),
    "PORSCHE": ("MACAN",),
    "RAM": ("RAM 1500", "RAMPAGE"),
    "RENAULT": ("ALASKAN", "KOLEOS", "MASTER"),
    "SUBARU": ("FORESTER",),
    "TOYOTA": ("GR YARIS", "HIACE", "HILUX", "RAV4", "SW4"),
    "VOLKSWAGEN": ("AMAROK", "TAOS", "TIGUAN", "VENTO"),
}


def technical(label):
    label = " ".join(label.split())
    for make in MAKES:
        if not label.startswith(make + " "):
            continue
        description = label[len(make) + 1:]
        for family in MODEL_FAMILIES.get(make, ()):
            if description.startswith(family + " "):
                return [make, family, description[len(family) + 1:], ""]
        return [make, description, "", ""]
    raise ValueError(f"Marca sin revisar: {label!r}")


def extract(raw, checksum):
    if hashlib.sha256(raw).hexdigest() != checksum:
        raise ValueError("El CSV original cambió. Revisá el encabezado y las marcas.")
    reader = csv.DictReader(io.StringIO(raw.decode("latin-1")), delimiter=";")
    if not {"Dominio", "Marca"}.issubset(reader.fieldnames or []):
        raise ValueError("Faltan las columnas técnicas de ARBA")
    records = {}
    for row in reader:
        plate = row["Dominio"].strip().upper()
        if not PLATE.fullmatch(plate) or plate in records:
            raise ValueError(f"Dominio inválido o repetido: {plate!r}")
        records[plate] = technical(row["Marca"])
    if not records:
        raise ValueError("El archivo no contiene vehículos")
    return records


def generate(november_raw, october_raw):
    november = extract(november_raw, SHA256)
    october = extract(october_raw, OLDER_SHA256)
    # El corte más nuevo acredita cada fila presente en ambos. Una diferencia de
    # ficha debe revisarse antes de descartar alguna de las dos observaciones.
    if any(november[k] != october[k] for k in november.keys() & october.keys()):
        raise ValueError("Los cortes de ARBA difieren en los datos del mismo dominio")
    only_october = {k: v for k, v in october.items() if k not in november}
    sources = {}
    for key, date, url, rows in (
        ("arba-pba", "27/11/2026", URL, november),
        ("arba-pba-octubre", "16/10/2026", OLDER_URL, only_october),
    ):
        sources[key] = {
            "nombre": "Provincia de Buenos Aires — ARBA",
            "fecha": f"Listado del {date}",
            "historico": True,
            "url": url,
            "registros": dict(sorted(rows.items())),
        }
    return {"schema": 3, "fuentes": sources}


def read_source(path, url):
    if path:
        return path.read_bytes()
    with urlopen(url, timeout=30) as response:
        return response.read()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivo", type=Path, help="CSV del 27/11/2026")
    parser.add_argument("--octubre", type=Path, help="CSV del 16/10/2026")
    parser.add_argument("--salida", type=Path, required=True)
    args = parser.parse_args()
    data = generate(read_source(args.archivo, URL), read_source(args.octubre, OLDER_URL))
    output = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    temp = args.salida.with_suffix(".tmp")
    temp.write_text(output + "\n", encoding="utf-8")
    temp.replace(args.salida)


if __name__ == "__main__":
    main()
