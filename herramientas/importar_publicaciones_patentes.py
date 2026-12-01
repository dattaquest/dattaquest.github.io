"""Reproduce las fichas técnicas de boletines oficiales e inventarios argentinos."""
import argparse
import json
from pathlib import Path
import tempfile

from importar_boletines_misiones import build as misiones
from importar_boletines_municipales import generate as municipios
from importar_boletines_santafe_tandil import build as santa_fe_tandil
from importar_flotas_caba_lomas import build as caba_lomas
from importar_flota_historica_entre_rios import build as entre_rios
from importar_patentes_remates import build as remates

DATA = Path(__file__).resolve().parents[1] / "otros-servicios/informacion-patentes/data"

def combine(publications):
    sources = {}
    for publication in publications:
        batch = publication["fuentes"]
        if publication["schema"] != 3 or not batch or sources.keys() & batch.keys():
            raise ValueError("Las fuentes deben tener un identificador único y esquema 3")
        sources.update(batch)
    return {"schema": 3, "fuentes": sources}

def build(cache):
    cache.mkdir(parents=True, exist_ok=True)
    er = entre_rios(cache, DATA)
    return combine([municipios(cache), caba_lomas(cache), er, misiones(cache, DATA, er),
                    santa_fe_tandil(cache), remates(cache)])

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archivos", type=Path, help="Carpeta para reutilizar las publicaciones originales")
    parser.add_argument("--salida", type=Path, default=DATA / "vehiculos-publicaciones.json")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        result = build(args.archivos or Path(tmp))
        with tempfile.NamedTemporaryFile(mode="w", dir=args.salida.parent, delete=False, encoding="utf-8") as file:
            json.dump(result, file, ensure_ascii=False, separators=(",", ":"))
            file.write("\n")
        Path(file.name).replace(args.salida)
