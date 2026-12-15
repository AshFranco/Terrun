"""Reúne en un solo listado todo lo que una historia debe cumplir (guía §5 paso 7, D-23).

Uso (desde la raíz del repo):
  python3 scripts/revision_completitud.py CTZ-50 [CTZ-41 ...] [--claves zone_ownership,zone_event,/zones]

Saca, para cada historia:
  1. su fila del backlog y su sección de criterios detallados (docs/producto/criterios-*.md);
  2. las historias que dependen de ella (columna "Depende de" del backlog) con sus criterios: lo que van a necesitar;
  3. las filas de la matriz de trazabilidad del LLD (§10) y de las pantallas (§5.2) que mencionan las claves dadas
     (tablas, endpoints, trabajos);
  4. los casos MT del LLD §9 que citan esas historias;
  5. la Definition of Done de CONTRIBUTING.md.
Cada línea con "- [ ]" o cada fila es un punto a cerrar con evidencia (prueba, archivo) o con una decisión registrada.
"""

import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
BACKLOG = RAIZ / "docs" / "03-BACKLOG.md"
LLD = RAIZ / "docs" / "02-LLD.md"
CONTRIBUTING = RAIZ / "CONTRIBUTING.md"
CRITERIOS = sorted((RAIZ / "docs" / "producto").glob("criterios-*.md"))


def filas_backlog():
    filas = {}
    for linea in BACKLOG.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\| (CTZ-\d+[a-z]?) \|", linea)
        if m:
            filas[m.group(1)] = linea
    return filas


def dependencias(fila):
    celdas = [c.strip() for c in fila.strip("|").split("|")]
    return set(re.findall(r"CTZ-\d+[a-z]?", celdas[4])) if len(celdas) > 4 else set()


def seccion_criterios(historia):
    for archivo in CRITERIOS:
        texto = archivo.read_text(encoding="utf-8")
        m = re.search(rf"^### `{re.escape(historia)}`.*?(?=^### |^# |\Z)", texto, re.S | re.M)
        if m:
            return f"({archivo.name})\n{m.group(0).strip()}"
    return "(sin criterios detallados en docs/producto/criterios-*.md)"


def filas_lld_con(claves):
    # Filas de tabla y también viñetas y líneas de algoritmos (§4 escribe las reglas en viñetas, no en tablas)
    salida = []
    seccion = ""
    for linea in LLD.read_text(encoding="utf-8").splitlines():
        if linea.startswith("#"):
            seccion = linea.strip("# ").strip()
            continue
        es_regla = linea.startswith(("|", "- ", "  ")) or (linea and not linea.startswith(("```", ">")))
        if es_regla and any(k in linea for k in claves):
            salida.append(f"[{seccion}] {linea.strip()}")
    return salida


def casos_mt(historias):
    texto = LLD.read_text(encoding="utf-8")
    return [l for l in texto.splitlines() if re.match(r"\| MT-\d+ \|", l)], historias


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    claves = []
    if "--claves" in sys.argv:
        claves = [c for c in sys.argv[sys.argv.index("--claves") + 1].split(",") if c]
        args = [a for a in args if a != sys.argv[sys.argv.index("--claves") + 1]]
    if not args:
        print(__doc__)
        sys.exit(1)

    backlog = filas_backlog()
    for historia in args:
        print(f"\n{'=' * 100}\n{historia}\n{'=' * 100}")
        print("\n## 1. Backlog\n" + backlog.get(historia, "(no está en el backlog)"))
        print("\n## 1b. Criterios detallados\n" + seccion_criterios(historia))

        dependientes = sorted(h for h, f in backlog.items() if historia in dependencias(f))
        print(f"\n## 2. Historias que dependen de {historia} ({len(dependientes)}): qué van a necesitar")
        for h in dependientes:
            print(f"\n### {h}\n{backlog[h]}\n{seccion_criterios(h)}")

    if claves:
        print(f"\n{'=' * 100}\n## 3. LLD (todas las secciones: tablas, viñetas y algoritmos) — líneas que mencionan: {', '.join(claves)}\n{'=' * 100}")
        for linea in filas_lld_con(claves):
            print(linea)

    print(f"\n{'=' * 100}\n## 4. Casos MT del LLD §9\n{'=' * 100}")
    for linea in casos_mt(args)[0]:
        print(linea)

    dod = re.search(r"## Definition of Done.*?(?=^## |\Z)", CONTRIBUTING.read_text(encoding="utf-8"), re.S | re.M)
    print(f"\n{'=' * 100}\n## 5. Definition of Done\n{'=' * 100}\n" + (dod.group(0).strip() if dod else "(no encontrada)"))


if __name__ == "__main__":
    main()
