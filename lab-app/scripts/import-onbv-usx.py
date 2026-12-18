"""Build the public ONBV reader assets from the official DBL/USX ZIP."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile


def parse_book(root, code, verse_limits):
    if root.get("version") != "3.0" or root.find("book").get("code") != code:
        raise ValueError(f"Unexpected USX book: {code}")
    chapters, verses = [], Counter()
    chapter_id = verse_id = None
    for element in root:
        if element.tag == "chapter":
            if "sid" in element.attrib:
                number = len(chapters) + 1
                chapter_id = f"{code} {number}" if chapter_id is None else None
                if chapter_id is None or element.get("sid") != chapter_id or element.get("number") != str(number):
                    raise ValueError(f"Invalid chapter start in {code}")
                chapters.append([])
            else:
                if chapter_id is None or element.get("eid") != chapter_id or verse_id:
                    raise ValueError(f"Invalid chapter end in {code}")
                chapter_id = None
            continue
        if chapter_id is None:
            if element.tag == "book" or element.get("style") in {"rem", "h", "toc1", "toc2", "toc3", "mt1"}:
                continue
            raise ValueError(f"Unexpected content outside chapters in {code}")
        if element.tag != "para":
            raise ValueError(f"Unexpected chapter element: {element.tag}")

        parts = []

        def append_text(value, style=None):
            # Whitespace-only XML indentation contains line feeds. Preserve spaces
            # between inline nodes and every character of actual paragraph text.
            if value and (value.strip() or "\n" not in value):
                parts.append({"text": value, **({"style": style} if style else {})})

        append_text(element.text)
        for inline in element:
            if inline.tag == "verse":
                if "sid" in inline.attrib:
                    number = verses[len(chapters)] + 1
                    expected_id = f"{chapter_id}:{number}"
                    if verse_id or inline.get("sid") != expected_id or inline.get("number") != str(number):
                        raise ValueError(f"Unexpected verse marker at {expected_id}")
                    verse_id = expected_id
                    verses[len(chapters)] = number
                    parts.append({"verse": number})
                else:
                    if verse_id is None or inline.get("eid") != verse_id:
                        raise ValueError(f"Invalid verse end in {chapter_id}")
                    verse_id = None
            elif inline.tag == "note":
                parts.append({"note": "".join(inline.itertext())})
            elif inline.tag == "char":
                append_text("".join(inline.itertext()), inline.get("style"))
            else:
                raise ValueError(f"Unexpected inline USX element: {inline.tag}")
            append_text(inline.tail)
        chapters[-1].append({"style": element.attrib["style"], "parts": parts})

    if chapter_id or verse_id or len(chapters) != len(verse_limits) or verses != verse_limits:
        raise ValueError(f"USX does not match the supplied versification: {code}")
    return chapters


def read_bundle(path):
    with ZipFile(path) as archive:
        metadata = ET.fromstring(archive.read("metadata.xml"))
        promo = metadata.find("./promotion/promoVersionInfo")
        copyright_lines = ["".join(p.itertext()) for p in promo.findall("p")]
        notice = copyright_lines[:4]
        if notice[:2] != ["".join(p.itertext()) for p in metadata.findall("./copyright/fullStatement/statementContent/p")]:
            raise ValueError("Copyright statements disagree")
        license_url = "https://creativecommons.org/licenses/by-sa/4.0"
        license_nodes = [p for p in promo.findall("p") if any(a.get("href") == license_url for a in p.findall("a"))]
        if len(license_nodes) != 1:
            raise ValueError("Expected official CC BY-SA 4.0 notice")
        link = license_nodes[0].find("a")
        license_text = [license_nodes[0].text, link.text, link.tail]

        limits = {}
        for line in archive.read("release/versification.vrs").decode("utf-8-sig").splitlines():
            if re.fullmatch(r"[A-Z0-9]{3}(?: \d+:\d+)+", line):
                code, *counts = line.split()
                limits[code] = dict(tuple(map(int, item.split(":"))) for item in counts)

        names = {item.get("id"): item.findtext("long") for item in metadata.findall("./names/name")}
        publication = metadata.find("./publications/publication[@default='true']/structure")
        files = [item for item in publication.findall("content") if item.get("src", "").startswith("release/USX_1/")]
        all_usx = {name for name in archive.namelist() if re.fullmatch(r"release/USX_1/[^/]+\.usx", name)}
        if len(files) != 66 or len(all_usx) != 66 or {item.get("src") for item in files} != all_usx:
            raise ValueError("Expected exactly the 66 published USX books")
        catalog, books = [], {}
        for item in files:
            code = item.attrib["role"]
            chapters = parse_book(ET.fromstring(archive.read(item.attrib["src"])), code, limits[code])
            books[code] = chapters
            catalog.append({"id": code, "name": names[item.attrib["name"]], "chapters": len(chapters)})
    if len(books) != 66 or sum(map(len, books.values())) != 1189:
        raise ValueError("Unexpected publication canon")
    return {"notice": notice, "license": license_text, "licenseUrl": license_url, "books": catalog}, books


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("archive", type=Path)
    cli.add_argument("--app-dir", type=Path, default=Path(__file__).resolve().parents[1])
    args = cli.parse_args()
    catalog, books = read_bundle(args.archive)
    for code, chapters in books.items():
        write_json(args.app_dir / "public" / "bible" / "onbv" / f"{code}.json", chapters)
    write_json(args.app_dir / "src" / "data" / "onbv.json", catalog)
    print("ONBV: 66 livros, 1189 capítulos validados.")


if __name__ == "__main__":
    main()
