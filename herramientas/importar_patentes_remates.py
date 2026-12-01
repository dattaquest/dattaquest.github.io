"""Recupera sólo identificaciones técnicas explícitas de avisos de remate del Boletín Oficial."""
import argparse
from collections import defaultdict
from datetime import date
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.request import urlopen

# Edición, fecha de publicación, página, identificador oficial de descarga, SHA-256 del PDF.
ISSUES = [
    ('34.124', '2019-05-29', 62, 'd794c005764ab0e41612e22cccd30ef2daa94d9b1da8d20506336e85fe00b4ec', 'd794c005764ab0e41612e22cccd30ef2daa94d9b1da8d20506336e85fe00b4ec'),
    ('34.520', '2020-11-12', 56, '142b8fcb127767f193f875e8e402e0050992bf0d7f4dab1faba8f735d14d7135', '142b8fcb127767f193f875e8e402e0050992bf0d7f4dab1faba8f735d14d7135'),
    ('34.644', '2021-04-30', 64, '87709c41c02151666a602826f1d949d0b3187f53e7e629885b7f430176540434', '87709c41c02151666a602826f1d949d0b3187f53e7e629885b7f430176540434'),
    ('34.717', '2021-08-05', 55, 'f5b0e4daceeffd296385d4eafcfbff7feed32983d1fc934ed50f56be4279d663', 'f5b0e4daceeffd296385d4eafcfbff7feed32983d1fc934ed50f56be4279d663'),
    ('35.614', '2025-02-20', 53, '19bf813543f679eb9978b732a1b762252bc41a2647d0291ffbee43ddaa5088d5', '19bf813543f679eb9978b732a1b762252bc41a2647d0291ffbee43ddaa5088d5'),
    ('35.801', '2025-12-01', 75, '556ee44653641edcb2c4ff0bfaaca6500d63b11f657ac6e59f2441f57bda2f1c', '556ee44653641edcb2c4ff0bfaaca6500d63b11f657ac6e59f2441f57bda2f1c'),
    ('35.850', '2026-02-11', 57, '455d36a20829bacd0ff226611380843d206ce548f4ef06e0143721756de5e7d7', '455d36a20829bacd0ff226611380843d206ce548f4ef06e0143721756de5e7d7'),
    ('35.856', '2026-02-23', 44, '14870895b4996af0b43d9dbae41dd2b1ed136ba0a6ca9c529432e9fd94b6a32e', '14870895b4996af0b43d9dbae41dd2b1ed136ba0a6ca9c529432e9fd94b6a32e'),
    ('35.895', '2026-04-23', 82, '73cd796fe3996d3d73df0ffd2e15c9ae761c3b66ab2cb261d9431bccad5f68a2', '73cd796fe3996d3d73df0ffd2e15c9ae761c3b66ab2cb261d9431bccad5f68a2'),
    ('35.915', '2026-05-22', 80, 'b554b62375b6f50886cedcd63d2767252e685bbbcf6b4db768fa2ff8fea7cc25', 'b554b62375b6f50886cedcd63d2767252e685bbbcf6b4db768fa2ff8fea7cc25'),
    ('36.026', '2026-11-03', 70, '710ff6b5e5d3f064555f33f7121ba708e8cdb6f9871a66f610b2f64c49baaa63', '710ff6b5e5d3f064555f33f7121ba708e8cdb6f9871a66f610b2f64c49baaa63'),
]
BASE = "https://otslist.boletinoficial.gob.ar/ots/download/{}/0/"
MAKES = r"(?P<make>BAJAJ|CHEVROLET|CITRO[EË]N|FIAT|FORD|HONDA|JEEP|NISSAN|PEUGEOT|RENAULT|TOYOTA|VOLKSWAGEN)"
PLATE = r"(?P<plate>[A-Z]{2}[0-9]{3}[A-Z]{2}|[A-Z]{3}[0-9]{3}|[A-Z][0-9]{3}[A-Z]{3}|[0-9]{3}[A-Z]{3})"
MODEL = r"(?P<model>[A-Z0-9][A-Z0-9ÁÉÍÓÚÜÑ .+()/-]{0,62}?)"
YEAR = r"(?P<year>(?:19|20)[0-9]{2})"
BODY = r"(?:(?:SEDAN|SENDA|FURGON|MOTOCICLETA|PICK[ -]?UP|RURAL|BERLINA|HATCHBACK)[A-Z 0-9-]{0,18},\s*)?"
# Cada patrón exige que marca, modelo, año y dominio pertenezcan a una misma ficha.
LAYOUTS = [
    PLATE + r",\s*" + MAKES + r",?\s+" + BODY + MODEL + r",?\s+" + YEAR,
    MAKES + r",\s*" + BODY + MODEL + r",?\s+" + YEAR + r",?\s+" + PLATE,
    MAKES + r",\s*" + BODY + MODEL + r",\s*" + PLATE + r",\s*" + YEAR,
    MAKES + r"\s+" + MODEL + r"\s*/" + YEAR + r";\s*" + PLATE,
    r"MARCA:\s*" + MAKES + r",\s*TIPO:\s*[^,;]{1,35},\s*MODELO:\s*" + MODEL + r",\s*AÑO:\s*" + YEAR + r",\s*DOMINIO:\s*" + PLATE,
    r"MARCA:\s*" + MAKES + r",\s*MODELO:\s*" + MODEL + r",\s*TIPO:\s*[^;()]{1,200}?MODELO AÑO:\s*" + YEAR + r",\s*DOMINIO:\s*" + PLATE,
]
PATTERNS = [re.compile(r"\b"+pattern+r"\b") for pattern in LAYOUTS]
# Las ediciones alternan campos libres y nombres personales. Exigir una familia comercial reconocida en el comienzo de la descripción.
FAMILIES = {
    "BAJAJ": "ROUSER|BOXER|DOMINAR",
    "CHEVROLET": "AGILE|AVEO|ASTRA|CAPTIVA|CELTA|CLASSIC|CORSA|CRUZE|MERIVA|ONIX|PRISMA|S10|SEDAN CLASSIC|SPARK|SPIN|TRACKER",
    "CITROEN": "BERLINGO|C ?[345]|JUMPER|JUMPY",
    "FIAT": "500|ARGO|CRONOS|DOBLO|DUCATO|FIORINO|GRAND SIENA|MOBI|NUEVO PALIO|PALIO|PULSE|PUNTO|QUBO|SIENA|STRADA|TORO|UNO",
    "FORD": "ECOSPORT|FIESTA|FOCUS|KA|RANGER|TERRITORY|TRANSIT",
    "HONDA": "CIVIC|CITY|FIT|HR-V|XR",
    "JEEP": "COMPASS|RENEGADE",
    "NISSAN": "FRONTIER|KICKS|MARCH|SENTRA|VERSA",
    "PEUGEOT": "20[678]|30[178]|2008|3008|408|EXPERT|PARTNER",
    "RENAULT": "ALASKAN|CAPTUR|CLIO|DUSTER|FLUENCE|KANGOO|KOLEOS|KWID|LOGAN|MEGANE|NUEVO SANDERO|OROCH|SANDERO|SYMBOL",
    "TOYOTA": "COROLLA|ETIOS|HILUX|SW4|YARIS",
    "VOLKSWAGEN": "AMAROK|BORA|FOX|GOL|GOLF|NIVUS|NUEVO POLO|POLO|SAVEIRO|SURAN|TAOS|T-CROSS|TIGUAN|UP|VENTO|VIRTUS|VOYAGE",
}

def technical_rows(page, edition_year):
    rows = defaultdict(set)
    page = " ".join(page.upper().split())
    for pattern in PATTERNS:
        for match in pattern.finditer(page):
            plate, make, model, year = match.group("plate", "make", "model", "year")
            make = make.replace("Ë", "E")
            if not re.match(r"(?:" + FAMILIES[make] + r")(?:\b|$)", model):
                continue
            if int(year) > edition_year + 1 or int(year) < 1900:
                continue
            rows[plate].add((make, model, "", year))
    return {p: list(values.pop()) for p, values in sorted(rows.items()) if len(values) == 1}

def build(cache):
    result = {}
    for number, issued, page_number, ref, checksum in ISSUES:
        url = BASE.format(ref)
        pdf = cache / (ref + ".pdf")
        if not pdf.exists():
            with urlopen(url, timeout=45) as response:
                data = response.read()
            if hashlib.sha256(data).hexdigest() != checksum:
                raise ValueError(f"El PDF de la edición {number} cambió.")
            pdf.write_bytes(data)
        if hashlib.sha256(pdf.read_bytes()).hexdigest() != checksum:
            raise ValueError(f"Archivo inválido en la caché de la edición {number}.")
        page = str(page_number)
        content = subprocess.check_output(["pdftotext", "-f", page, "-l", page, "-layout", str(pdf), "-"]).decode("utf-8")
        records = technical_rows(content, date.fromisoformat(issued).year)
        if not records:
            raise ValueError(f"No se recuperaron fichas de la edición {number}.")
        result["bora-remates-" + number] = {
            "nombre": f"Boletín Oficial de la República Argentina — edición {number}, pág. {page}",
            "fecha": date.fromisoformat(issued).strftime("%d/%m/%Y"), "historico": True,
            "url": url + "#page=" + page, "registros": records,
        }
    return {"schema": 3, "fuentes": result}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivos", type=Path)
    parser.add_argument("--salida", type=Path, required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        cache = args.archivos or Path(tmp)
        cache.mkdir(parents=True, exist_ok=True)
        data = build(cache)
        out = args.salida.with_suffix(".tmp")
        out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        out.replace(args.salida)
