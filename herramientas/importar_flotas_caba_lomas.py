"""Extrae las fichas técnicas publicadas por GCBA y Lomas de Zamora.

Dependencias: PyMuPDF y pdftotext (Poppler). Los PDF se comprueban con SHA-256.
"""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.request import Request, urlopen

import pymupdf

OUTPUT = Path(__file__).resolve().parents[1] / "otros-servicios/informacion-patentes/data/vehiculos-municipales.json"
CABA = "https://documentosboletinoficial.buenosaires.gob.ar/publico/PE-RES-MHFGC-MHFGC-622-25-ANX-2.pdf"
LOMAS_INDEX = "https://formularios.lomasdezamora.gov.ar/VehiculosComp.aspx"
LOMAS_BASE = "https://webextra.lomasdezamora.gov.ar/consolasitio/subidas/listadovehiculos/"
CABA_HASH = "8de6bfca0bfdfaee637f4f71cb8844d453a79887f44dc6587a47e290fc795d08"
PLATE = re.compile(r"(?:[A-Z]{3}\d{3}|\d{3}[A-Z]{3}|A[A-I]\d{3}[A-Z]{2}|A\d{3}[A-Z]{3})", re.ASCII)
MODEL = re.compile(r"[A-ZÁÉÍÓÚÜÑ0-9][A-ZÁÉÍÓÚÜÑ0-9 ()+.,/–-]{0,69}")
ROAD = re.compile(r"AUTOM[ÓO]VIL|AUTOM[ÓO]VILES|PICK UP|UTILITARIO|CAMIONES|MOTOCICLETA|MINI [ÓO]MNIBUS|MOTORHOME|AUTO EL[ÉE]CTRICO|JEEP")
MAKES = set(("AGRALE|ALFA ROMEO|APPIA|APRILIA|AUDI|BAJAJ|BETA|BMW|BRAVA|CERRO|CHERY|CHEVROLET|CHRYSLER|"
             "CITROEN|CORVEN|DAELIM|DAEWOO|DAIHATSU|DODGE|FIAT|FORD|GARELLI|GILERA|GMC|GUERRERO|HERO|"
             "HONDA|HYUNDAI|IKA|IMSA|ISUZU|IVECO|JEEP|JIANSHE|JINCHENG|KAWASAKI|KEEWAY|KELLER|KIA|KTM|"
             "KYMCO|LADA|LAND ROVER|LEGNANO|LIFAN|MAVERICK|MAZDA|MERCEDES BENZ|MELEX|MINI|MITSUBISHI|MONDIAL|"
             "MOTOMEL|NISSAN|OPEL|PEUGEOT|POLARIS|PORSCHE|RASTROJERO|RENAULT|ROVER|SCANIA|SEAT|SIAM|SSANGYONG|"
             "SUBARU|SUNRA|SUZUKI|TOYOTA|VOLKSWAGEN|VOLVO|YAMAHA|ZANELLA").split("|"))
ALIASES = {"M.BENZ": "MERCEDES BENZ", "M. BENZ": "MERCEDES BENZ", "MERCEDES-BENZ": "MERCEDES BENZ",
           "VW": "VOLKSWAGEN", "CITROËN": "CITROEN"}
MAKES_PATTERN = re.compile(r"^(" + "|".join(map(re.escape, sorted(MAKES | ALIASES.keys(), key=len, reverse=True))) + r")(?=$|[ ./-])")
WARNING = re.compile(r"AP[OÓ]CRIF|ADULTER|CLONAD|FALS[AOI]|MELLIZ|BOLIVIA|CHILE|PARAGUA|URUGUA|BRASIL|EXTRANJER")
BAD_MODEL = re.compile(r"\b(?:SIN|DESCONOCIDO|NO|DOMINIO|CHASIS|MOTOR|SERIE|CUADRO)\b|[0-9]{7,}|[A-Z0-9]{14,}")
MISSING = {"S/D", "S/M", "S/N", "SD", "NN", "N/D", "N/N", "NO VISIBLE", "ILEGIBLE"}
TYPE_OR_CAPACITY = re.compile(r"PICK[ -]?UP|SCOOTER|SED[AÁ]N|\d+\s*CC")

def clean(value):
    return " ".join((value or "").upper().split())

COLORS = "NEGRO|NEGRA|ROJO|ROJA|BLANCO|BLANCA|AZUL|BORDO|BORDÓ|GRIS|PLATA|PLATEADO|PLATEADA|NARANJA|AMARILLO|AMARILLA|VERDE|VIOLETA|CELESTE"
COLOR_SUFFIX = re.compile(r"(?:^|[ ,/-])(?:COLOR +)?(?:" + COLORS + r")(?:(?:[ /-]+(?:Y +)?)(?:" + COLORS + r"))*$")

def vehicle(plate, make, model, year=""):
    plate = re.sub(r"[ -]", "", clean(plate))
    if not PLATE.fullmatch(plate) or plate[:3] in {"XXX", "ZZZ"}:
        return None
    make, model = clean(make), clean(model)
    match = MAKES_PATTERN.match(make)
    if not match:
        return None
    suffix = make[match.end():].strip(" /.-")
    if suffix and model and suffix != model:
        return None
    model = model or suffix
    if not year:
        model = COLOR_SUFFIX.sub("", model).strip(" ,/-")
    if not MODEL.fullmatch(model) or model in MISSING or BAD_MODEL.search(model) or TYPE_OR_CAPACITY.fullmatch(model):
        model = ""
    return plate, (ALIASES.get(match[1], match[1]), model, "", year)

def fetch(directory, filename, url, expected_hash):
    path = directory / filename
    if not path.exists():
        with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=45) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != expected_hash:
            raise ValueError(f"Revisá la edición del archivo {filename}")
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected_hash:
        raise ValueError(f"Cambió el contenido de {filename}")
    return path

def caba_rows(path):
    layout = subprocess.check_output(["pdftotext", "-layout", str(path), "-"]).decode()
    if not re.search(r"DOMINIO\s+MARCA\s+MODELO\s+N° DE CHASIS\s+N° DE MOTOR\s+AÑO FABRICACION", layout):
        raise ValueError("La tabla de la flota administrativa cambió de columnas")
    for line in layout.splitlines():
        match = re.match(r"^\s*\d+\s+([A-Z0-9]{6,7})\s+(.+)", line)
        if not match:
            continue
        cells = re.split(r"\s{2,}", match[2])
        if len(cells) < 6:
            continue
        make, model, chassis, _, year, category = map(clean, cells[:6])
        # La planilla también identifica el chasis por sus últimos ocho caracteres.
        if not re.fullmatch(r"(?:[A-HJ-NPR-Z0-9]{17}|[A-Z0-9]{8})", chassis) or not re.fullmatch(r"(?:19\d{2}|20(?:[01]\d|2[0-5]))", year):
            continue
        if not ROAD.match(category) or "POLICIAL" in category:
            continue
        record = vehicle(match[1], make, model, year)
        if record:
            yield record

def lomas_rows(path):
    with pymupdf.open(path) as document:
        for page in document:
            for table in page.find_tables().tables:
                header = None
                for row in table.extract():
                    cells = [clean(v) for v in row]
                    if "DOMINIO" in cells and ("MARCA Y MODELO" in cells or "MARCA" in cells and "MODELO" in cells):
                        header = cells
                        continue
                    if not header or len(cells) != len(header) or WARNING.search(" ".join(cells)):
                        continue
                    if "MARCA Y MODELO" in header:
                        make, model = cells[header.index("MARCA Y MODELO")], ""
                    else:
                        make, model = cells[header.index("MARCA")], cells[header.index("MODELO")]
                    record = vehicle(cells[header.index("DOMINIO")], make, model)
                    if record:
                        yield record

def source(name, date, url, entries):
    observations = defaultdict(set)
    for plate, fields in entries:
        observations[plate].add(fields)
    records = {p: next(iter(values)) for p, values in sorted(observations.items()) if len(values) == 1}
    if not records:
        raise ValueError(f"{name} no produjo registros")
    return {"nombre": name, "fecha": date, "url": url, "historico": True, "registros": records}

def build(directory):
    file = fetch(directory, "flota-2.pdf", CABA, CABA_HASH)
    caba = source("CABA — Inventario de la flota administrativa", "31/01/2025 · año de fabricación", CABA, caba_rows(file))
    caba["tipoAnio"] = "fabricacion"
    def municipal_records():
        for filename, digest in LOMAS_FILES.items():
            file = fetch(directory, filename, LOMAS_BASE + filename, digest)
            yield from lomas_rows(file)
    lomas = source("Buenos Aires — Municipalidad de Lomas de Zamora", "Nóminas 2021–2026", LOMAS_INDEX, municipal_records())
    return {"schema": 3, "fuentes": {"caba-flota-civil": caba, "lomas-de-zamora": lomas}}

LOMAS_FILES = {
    "01062023020322p.m..pdf": "0b8b803a632e7afe5e45b8d5ca8560a7cb789e269eef03d19122b4ad4db6953a",
    "01112021022130p.m..pdf": "103057d5eb8ea1e750c81f2ab23114f27afda149148d30fc894f8b4c59d92e12",
    "01112022123803p.m..pdf": "db11a9a1174a4255879c348106305e7bb4c2b067ce47dc0c38501a99edc3a49e",
    "03122021062609p.m..pdf": "d7e2cffac1328f46563c3805a7eefe8bb780a3544a45c67b4e81d2c474ee8ec0",
    "04072025020345p.m..pdf": "2744fcd9f7e2ecb68530b2b53394dd1b22b658dfeec10f91430d092f2b2a62a8",
    "04112021082112a.m..pdf": "835ec26577d758eca294b6a7d0b45ea8eaa76c40df9fec0ebd34c831fe713daf",
    "05052021113816p.m..pdf": "708731179d597ab6b4dccab2bff4c02bb59e5ce76b88e9a1b504d54a312a57df",
    "06062022112138a.m..pdf": "5927b88140b978b19e4c5e6c17f75aed42c4392ae048bcf60bed909826813fb6",
    "07082026125112p.m..pdf": "9b3a42ba30e909b746db7f02505810fedf3f8c7bc1e8a66b68ed8d49ca07ed68",
    "09122025101153a.m..pdf": "e0aff8bb912a26bec53a64250d8d4b45e87ca424c09b28a184c514c6d419b0a9",
    "10012025092301a.m..pdf": "c390c652f9d4d54e092e514396de3fc9408d53e9e47ea3d2c92efdd603f801be",
    "10042023082512a.m..pdf": "928a56c17a252d64ca0bfd6b25f51149ec9e6649591cf653a782fa2bb1cd6d18",
    "10082023123402p.m..pdf": "0979129aae6169c8ce48141b3913b7a7c432d474639912d7bb55f1dcf33d66a3",
    "10122024082756a.m..pdf": "0fc92a7dd28702dffaeefdc685ce27a1fa107f9c2b129697d2f0d851946f23b0",
    "11012022034717p.m..pdf": "517a6fb32bdf4e137a30eefd12eb98ca1b56d17f0c7212d81182175c5aba07d5",
    "11112021125503p.m..pdf": "5de004d9f982fb7dc6f474cdcda723e57d1c29d32ad65e24c4ec1148ac1c08ee",
    "12012022013615p.m..pdf": "ad899c5c588c7c255f77e7dec472a1cccccfc2d88eae5ae2ae64da3a5d7e0f1f",
    "12072024115921a.m..pdf": "9bf3be102d687d6dea4ea37eeda208ae5fe57a665216b153c7b028dbf652322d",
    "12102021011301p.m..pdf": "b1ef963374efcfd35ce07708fd34e5ddaabdfab561da73f5e4da5968f31dc4f7",
    "13012021050414p.m..pdf": "91c186090f3df69f431425c4e0547cb95f59502a0638255a90bae3ff5a1226b1",
    "13042022103510a.m..pdf": "4caca4169c093bb5a4e56a07ecf192cd52dc8b90771bb96a7e12c84450be4734",
    "13072021112415a.m..pdf": "3d6e6a4d72d3fc7f77c5dea2fdf82e1a63158053f4c5d98b69c8d227382cb2cc",
    "14022022032819p.m..pdf": "742182728fd60d4655e1dc7e0c191b71242aa3a0070fc7d25fb557ecfc5b9567",
    "14032022122426p.m..pdf": "33cbbd7108bf44a685c4558a3bbe43b00181035b4ded5b134b1a33502611379f",
    "15072025092350a.m..pdf": "9e933db80649fd7dbef4e59e6208063e34a504ec9b2376a1d0568c98f4afe7a3",
    "16012023122712p.m..pdf": "29289a4bffd9a58f28e50b01e3f1726a07422b25768f9898f85b7bebf4da8d6b",
    "17032025101519a.m..pdf": "b1c12a6f498e44c0688b092f5f895204bba14db7e57c05a27fbb193d8323a9c7",
    "18012023083742a.m..pdf": "29289a4bffd9a58f28e50b01e3f1726a07422b25768f9898f85b7bebf4da8d6b",
    "18092025123937p.m..pdf": "2ef600cc3547429000ad8b0466af2b8349e812fe5b234334a9e0d0299e9516fe",
    "18092025124003p.m..pdf": "a0994c2e40edf44c3a14196a7c0b017311effc1c7217488a8700bfb541887834",
    "20032025105303a.m..pdf": "75796e6c95f400574a005614c64d30137554398279df068b10d7fc53a1f98bde",
    "20122021014537p.m..pdf": "c87a22cd0baa328aaa79c5ab77d0a9cea2d16945a75ce7f504e505b4ec5ff2d1",
    "21072022030626p.m..pdf": "7f033c22c3a903ed7b8c42eb8893a8318852ced2fac7d19e4011f80bb85e20ed",
    "21092021025023p.m..pdf": "292b37e5afffbadd2ede8d17a477a6a0d27343148a9bf5377d57755bc16f5187",
    "21092021025237p.m..pdf": "b9bdda5c8f906f2d1304da2cf10554cf180fae914c17dfc83fa3071f0028d2a7",
    "21092021025244p.m..pdf": "e84cdcb05d35393204979f17001cf624e1bc11cd4866ef014622a70e5ab1a3d6",
    "22012024041425p.m..pdf": "e9d1eedb4620cae00856456ffac8b708a0a85cf4fff78f75a507691eed81a7f6",
    "22042024040422p.m..pdf": "87c0b1a75fcbf892c3d2a75f875a0b465914f2d841d004b2bbdcd7e5c1748f85",
    "22112024102503a.m..pdf": "cf4ce72c243fa84714adff4b2badafe8fd1e0cf97900a25f369adca4bdfe2776",
    "23052022104014a.m..pdf": "10e112c7a1922112c2f265d226bbfc74a58ef22bbba4fa61df06b56ba81ffe3f",
    "23122021010055p.m..pdf": "a626b16d187449b33c22993db570223e99843acfdc6090dfe59e2459de718df8",
    "24062026111327a.m..pdf": "e23d50e9fb59d58ab904c4451d2d6ce90b3f6ffcd9a0a20e4562c16af6901787",
    "25022026083709a.m..pdf": "d2a3d0de2d145477501bbaf00ef556457bc145f47ed57be7af4812f23c093390",
    "25102021011232p.m..pdf": "c3a14b17ae1664e0966f02a749ec4710536890483b9b03f8c23e27e50b191f80",
    "25112021125922p.m..pdf": "b1687005ddc22917c55869ccf611f912e0268afd59d7bcb1555a8bd3ce2285b0",
    "26042022085640a.m..pdf": "48f01d7075abec526d1995e2f77a240dbe104bd39b83f2dafa0f7246db743b8f",
    "26102023110903a.m..pdf": "42b752e6a26916bd22543c26adb068baffa43fdc886c46b99114b91dfab562fb",
    "27092022023831p.m..pdf": "0e1d7a2cb802970b41a205968a69fe87bff66d7820ae2fdd6a68a19cdf1244ac",
    "28062022064636p.m..pdf": "4a0542ecb0d233a1855860e5639973cc1c3acdcb96dd954282d32f11b4b2aef5",
    "29082024093350a.m..pdf": "937a7294de549524ff5ac1f8d027de4624ff03e4bf81b0cd27d3ec4d67c6fa2b",
    "29122021050829p.m..pdf": "8032621910ac5cce334c1f0725a87f98801b9d3c19b016f5b5bcb6bc74714bd1",
    "30102024093144a.m..pdf": "37886d6340830eed5f223aebe52ea16695a4d227e690cb9645e63d08e8ac6392",
}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivos", type=Path)
    parser.add_argument("--salida", type=Path, default=OUTPUT)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        work = args.archivos or Path(tmp)
        work.mkdir(parents=True, exist_ok=True)
        result = build(work)
        out = args.salida.with_suffix(".tmp")
        out.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        out.replace(args.salida)
        for item in result["fuentes"].values():
            print(item["nombre"], len(item["registros"]))
