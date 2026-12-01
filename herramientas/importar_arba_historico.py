"""Reproduce las fichas técnicas nuevas de las nóminas históricas públicas de ARBA."""
import argparse
import csv
from datetime import datetime
import hashlib
import io
import json
from pathlib import Path
import re
import tempfile
from urllib.request import urlopen

# Los dos cortes más recientes del padrón ya están en vehiculos-arba.json.
SITE = Path(__file__).resolve().parents[1] / "otros-servicios/informacion-patentes/data"
OUTPUT = SITE / "arba-historico"
BASE_URL = "https://www.arba.gov.ar/archivos/temp/AutosARetener_{}.csv"
# En estos cortes, AZ698ZY es una serie atípica sin corroboración.
# La restricción sólo se aplica al importador de estas ediciones.
PLATE = re.compile(r"(?:[A-Z]{3}[0-9]{3}|A[A-I][0-9]{3}[A-Z]{2})")
BRANDS = ("MERCEDES BENZ", "ALFA ROMEO", "LAND ROVER", "VOLKSWAGEN", "TOYOTA", "FORD",
          "NISSAN", "RENAULT", "RAM", "IVECO", "CHEVROLET", "JEEP", "PEUGEOT", "BMW",
          "CITROEN", "FIAT", "DS", "SCANIA", "AGRALE", "HONDA", "MINI", "DFM", "AUDI",
          "KIA", "HYUNDAI", "FOTON", "VOLVO", "SUBARU", "MITSUBISHI", "PORSCHE",
          "ISUZU", "CHERY", "SUZUKI", "DODGE", "SMART", "GEELY", "LIFAN", "CHRYSLER",
          "JMC", "HINO", "LEXUS", "JAGUAR", "SSANGYONG", "MASERATI",
          "SEAT", "INFINITI", "HUMMER", "CADILLAC", "POLARIS", "LOTUS")
# Sólo se separa el detalle de la denominación cuando está identificado el nombre
# de familia. Concatenar los tres campos siempre recupera la cadena publicada.
FAMILIES = {
    "ALFA ROMEO": ("MITO", "GIULIETTA", "STELVIO"),
    "AUDI": ("Q5", "Q7", "A1", "A3", "A4", "TT", "Q3", "A5", "A6"),
    "BMW": ("X1", "X3", "X4", "X5", "X6"),
    "CHERY": ("TIGGO",),
    "CHEVROLET": ("S10", "SPIN", "CRUZE", "CAPTIVA", "SONIC", "COBALT", "TRAILBLAZER", "EQUINOX", "ONIX", "AGILE"),
    "CITROEN": ("C5 AIRCROSS", "C4 CACTUS", "C4 LOUNGE", "GRAND C4 PICASSO", "C4 PICASSO", "C3 AIRCROSS", "C3 PICASSO", "C3", "C4", "C5", "BERLINGO", "JUMPER", "C-ELYSEE"),
    "DODGE": ("JOURNEY", "CHALLENGER"),
    "DS": ("DS 7 CROSSBACK", "DS 7", "DS 9"),
    "FIAT": ("GRAND SIENA", "PUNTO", "TORO", "DUCATO", "STRADA", "DOBLO", "500L", "500", "IDEA", "LINEA"),
    "FORD": ("BRONCO SPORT", "F-150", "NUEVA RANGER", "RANGER", "NUEVO FOCUS", "FOCUS", "ECOSPORT", "FIESTA", "KUGA", "MAVERICK", "MONDEO", "TERRITORY", "TRANSIT"),
    "HONDA": ("CR-V", "HR-V", "CIVIC", "FIT", "PILOT", "CITY", "ACCORD"),
    "HYUNDAI": ("GRAND SANTA FE", "SANTA FE", "TUCSON", "CRETA", "STARIA"),
    "JEEP": ("GRAND CHEROKEE", "CHEROKEE", "COMMANDER", "COMPASS", "RENEGADE", "WRANGLER", "PATRIOT"),
    "KIA": ("SORENTO", "SPORTAGE", "SOUL", "CARNIVAL", "CERATO", "PICANTO"),
    "LAND ROVER": ("RANGE ROVER EVOQUE", "RANGE ROVER SPORT", "FREELANDER 2", "DISCOVERY SPORT", "DEFENDER"),
    "MASERATI": ("LEVANTE",),
    "MERCEDES BENZ": ("SPRINTER",),
    "MINI": ("COUNTRYMAN", "CLUBMAN", "COOPER"),
    "MITSUBISHI": ("L200", "L-200", "OUTLANDER", "MONTERO", "LANCER"),
    "NISSAN": ("NP300 FRONTIER", "FRONTIER", "X-TRAIL", "MURANO", "SENTRA", "VERSA", "LEAF", "NOTE", "MARCH"),
    "PEUGEOT": ("PARTNER PATAGONICA", "PARTNER", "207 COMPACT", "3008", "5008", "2008", "EXPERT", "BOXER", "208", "308", "408", "508", "207"),
    "PORSCHE": ("CAYENNE", "MACAN"),
    "RAM": ("RAM 1500", "RAM 2500", "RAMPAGE"),
    "RENAULT": ("DUSTER OROCH", "DUSTER", "KANGOO", "ALASKAN", "KOLEOS", "CAPTUR", "MASTER", "MEGANE", "FLUENCE"),
    "SMART": ("FORTWO", "FORFOUR"),
    "SUBARU": ("FORESTER", "OUTBACK"),
    "TOYOTA": ("COROLLA CROSS", "COROLLA", "GR YARIS", "HIACE", "HILUX", "RAV4", "SW4", "ETIOS", "YARIS", "LAND CRUISER"),
    "VOLKSWAGEN": ("GOLF VARIANT", "GOLF", "AMAROK", "TAOS", "TIGUAN ALLSPACE", "TIGUAN", "VENTO", "SURAN", "FOX"),
}
DESCRIPTION = re.compile(r"[A-ZÁÉÍÓÚÑÜ0-9][A-ZÁÉÍÓÚÑÜ0-9 ./+(),&'°º*:-]{0,114}")
IDENTIFIER = re.compile(r"\b(?:CUIT|DNI|NOMBRE|LOCALIDAD|PATENTE|DOMINIO|AP[ÓO]CRIF[AO]|ADULTERAD[OA])\b|\b[A-Z0-9]{16,17}\b|\d{7,}")

def technical(label):
    label = " ".join(label.upper().split())
    if not DESCRIPTION.fullmatch(label) or IDENTIFIER.search(label):
        return None
    for brand in BRANDS:
        if label.startswith(brand + " "):
            detail = label[len(brand) + 1:]
            for model in FAMILIES.get(brand, ()):
                if detail.startswith(model + " "):
                    return brand, model, detail[len(model) + 1:], ""
            return brand, detail, "", ""
    return None

def read_file(directory, day, digest):
    url = BASE_URL.format(day)
    file = directory / url.rsplit("/", 1)[1]
    if file.exists():
        data = file.read_bytes()
    else:
        with urlopen(ARCHIVE_URLS.get(day, url), timeout=45) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Cambió la publicación de ARBA del {day}")
    if not file.exists():
        file.write_bytes(data)
    return data

def newer_arba_plates(directory):
    recent = json.loads((directory / "vehiculos-arba.json").read_text(encoding="utf-8"))
    return {plate for source in recent["fuentes"].values() for plate in source["registros"]}


def write_shards(document, directory):
    # Las tres cifras son consecutivas tanto en ABC123 como en AB123CD.
    shards = [{"schema": 3, "fuentes": {}} for _ in range(10)]
    for key, source in document["fuentes"].items():
        metadata = {name: value for name, value in source.items() if name != "registros"}
        for plate, fields in source["registros"].items():
            digit = int(re.search(r"[0-9](?=[A-Z]*$)", plate).group())
            sources = shards[digit]["fuentes"]
            if key not in sources:
                sources[key] = {**metadata, "registros": {}}
            sources[key]["registros"][plate] = fields
    directory.mkdir(parents=True, exist_ok=True)
    for digit, shard in enumerate(shards):
        with tempfile.NamedTemporaryFile(mode="w", dir=directory, delete=False, encoding="utf-8") as destination:
            json.dump(shard, destination, ensure_ascii=False, separators=(",", ":"))
            destination.write("\n")
        Path(destination.name).replace(directory / f"{digit}.json")


def build(directory, known):
    latest = {}
    seen_labels = {}
    conflicts = set()
    excluded = 0
    for day, digest in sorted(FILES.items()):
        data = read_file(directory, day, digest)
        table = csv.DictReader(io.StringIO(data.decode("latin-1")), delimiter=";")
        if table.fieldnames != ["Dominio", "Deuda", "Valuación", "Marca", "Localidad"]:
            raise ValueError(f"Cabecera inesperada en {day}")
        for row in table:
            plate = row["Dominio"].strip().upper()
            label = " ".join(row["Marca"].upper().split())
            if not PLATE.fullmatch(plate):
                excluded += 1
                continue
            if plate in seen_labels and seen_labels[plate] != label:
                conflicts.add(plate)
            seen_labels[plate] = label
            fields = technical(label)
            if not fields:
                excluded += 1
                continue
            if " ".join(x for x in fields if x) != label:
                raise ValueError(f"El desglose cambia la denominación para {plate}")
            latest[plate] = day, fields
    sources = {}
    for day in sorted(FILES, reverse=True):
        regs = {plate: values for plate, (stamp, values) in sorted(latest.items())
                if stamp == day and plate not in known and plate not in conflicts}
        if regs:
            date = datetime.strptime(day, "%Y%m%d").strftime("%d/%m/%Y")
            sources[f"arba-historico-{day}"] = {
                "nombre": "Provincia de Buenos Aires — ARBA", "fecha": f"Listado del {date}",
                "url": ARCHIVE_URLS.get(day, BASE_URL.format(day)), "historico": True, "tipoVersion": "denominacion", "registros": regs,
            }
            print(day, len(regs))
    print("Dominios con ficha:", len(latest), "ya presentes:", len(known.intersection(latest)),
          "dominios con discordancias:", len(conflicts), "filas sin identificación admitida:", excluded)
    return {"schema": 3, "fuentes": sources}


# La fecha está en el nombre original publicado por ARBA.
FILES = {
    "20150206": "b48e793cfbf1c794d3ca0c4abcea78d589faf4a58cb9625bb935ab22d2757219",
    "20160307": "5e201b255d6932d2014a0c1b95c8a37fb599ca6e2938d7958835e8bdf62d87ba",
    "20170324": "6ead770d5e5c15a7377ab54becfd700db930e2f26eaf9d08e6f9e483cc509777",
    "20170602": "5028d73d1b296c4d078bb11fad85187d8c8d521ca578f4aea5a6ead679972fd8",
    "20170901": "e1062ff0595b8e94cb20de9fd5fba46df7c2e584254bfc4d8c996365154c3528",
    "20180205": "7aa6afa7f09f84bfddcc9051e1d8e28cf7c472a29803f5da93f23c4d24ae424a",
    "20200731": "5f77af1b04074c3b01061f15ae1dbba5c046ee9a61da73041cbc29374878a224",
    "20201023": "808f24f9bcaabb63a261755de08eb3f10465454c298dbbf6b1e4c70e8f3c72a3",
    "20211210": "1deda5487737e03d8f5fab705a5cf7c6848aa127e923a035386288be4ea5601d",
    "20220218": "5482a6bf0a613754811f98b3f3787d197f9c51df51c794f9acae7b2ba1f322bc",
    "20220624": "f4b0e2431d1bf12eb62bab778a0443661725e8dcc2a55beddf4a69d5f8cffcba",
    "20220708": "83b52a50fee886400b831124201abc1dae42cb87ccb14e38a5d68f24b2f6897a",
    "20220722": "ab528b3d882bb4f138af3d230cee944358e8afff297edc857484a56af09d7a63",
    "20221230": "bc0e36d728e64bfa15bbd712bdcfd3a34c2e3b3acc9383edcbdfeae9de924b1f",
    "20230405": "392afea2c2b95886ac4b9d68df3c3e66fe5780da208aa3f6ae915b9ab1d9592c",
    "20230421": "db9b03ef03642eab79f904235bf89323ad1a532e015b849e9f393702f0a460fc",
    "20230922": "5662ff636766e486f9f308b40ce922049d0c81a902bfea18d8e6edbdec927526",
    "20231229": "cb39b200f3a5c86bbff73ed64c983705c070f5bfd9eb77b6a122f874be30942d",
    "20240223": "3a791651c8d66de36f95ebf9b860cb02de478f2988f3abdd7dcecd60af1b635d",
    "20240607": "a998ce2175b4afe4e8770c96383fe594c6b9b9ed33553c03c125baed7c521c8b",
    "20241004": "6a6e802c87f3059635f1b0768357e3d6d0a88dc3516fe10a245fa7bc0580e7fb",
    "20250110": "5704b1aa49eb1b80b722a57e1371e9aba8b37e4dfe697fcc8b535f2480a596bd",
    "20250331": "ed99261dc3f6ae0607eba8a40629597d21fd4db6c19c52f64056dcf7b2ec16fd",
    "20260306": "87a82890a06fa6ca4a677e013c86b5bf21192610d723adb8cc9b0c595df146d1",
    "20260612": "fce3dd34b269e9e5dc84d354f8262f626b9ba1ec16086b72796967204d230dee",
}

# Copias fechadas de originales que ARBA retiró de su servidor.
ARCHIVE_URLS = {
    "20150206": "https://web.archive.org/web/20150319084631id_/http://www.arba.gov.ar/archivos/temp/AutosARetener_20150206.csv",
    "20160307": "https://web.archive.org/web/20160402215911id_/http://www.arba.gov.ar/archivos/temp/AutosARetener_20160307.csv",
    "20170324": "https://web.archive.org/web/20170712131000id_/http://www.arba.gov.ar/archivos/temp/AutosARetener_20170324.csv",
    "20170602": "https://web.archive.org/web/20170608210250id_/http://www.arba.gov.ar:80/archivos/temp/AutosARetener_20170602.csv",
    "20170901": "https://web.archive.org/web/20170908141319id_/http://www.arba.gov.ar:80/archivos/temp/AutosARetener_20170901.csv",
}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivos", type=Path, help="Carpeta de descargas de los originales")
    parser.add_argument("--base", type=Path, default=SITE, help="Carpeta con los JSON anteriores del sitio")
    parser.add_argument("--salida", type=Path, default=OUTPUT, help="Carpeta para los diez segmentos")
    args = parser.parse_args()
    if not args.base.is_dir():
        parser.error("La carpeta --base debe contener los archivos de datos del sitio")
    with tempfile.TemporaryDirectory() as tmp:
        directory = args.archivos or Path(tmp)
        directory.mkdir(parents=True, exist_ok=True)
        data = build(directory, newer_arba_plates(args.base))
        write_shards(data, args.salida)
