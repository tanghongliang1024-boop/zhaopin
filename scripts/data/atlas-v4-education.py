"""Rebuild the public education register from the four published MOE originals.

Usage: python scripts/data/atlas-v4-education.py DIR
DIR holds moe-majors.pdf, voc.docx, college-alias.docx and vb-alias.docx.
Requires pypdf; the DOCX tables use only the Python standard library.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from pypdf import PdfReader


NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
OUT = Path(__file__).resolve().parents[2] / "src/modules/career-atlas-v4/data"
REFS = {
    "moe-majors.pdf": "https://www.moe.gov.cn/srcsite/A08/moe_1034/s3882/202604/W020260427440749576927.pdf",
    "voc.docx": "https://t2.chei.com.cn/news/getfile/2293872807-2293872806-8d42e48185e6efc8c580dff9e81c36d6.docx",
    "college-alias.docx": "https://t3.chei.com.cn/news/getfile/2293872810-2293872806-4b198e59554bab266d170dea5ece1926.docx",
    "vb-alias.docx": "https://t4.chei.com.cn/news/getfile/2293872811-2293872806-5624ac81843cacd932409270314535f7.docx",
}


def tables(path):
    with ZipFile(path) as archive:
        xml = ET.fromstring(archive.read("word/document.xml"))
    for table in xml.findall(".//w:tbl", NS):
        yield [[
            "".join(x.text or "" for x in cell.findall(".//w:t", NS)).strip()
            for cell in row.findall("w:tc", NS)
        ] for row in table.findall("w:tr", NS)]


def bachelor(path):
    rows, aliases = [], []
    group = category = ""
    for page_no, page in enumerate(PdfReader(path).pages, 1):
        for line in page.extract_text(extraction_mode="layout").splitlines():
            if match := re.match(r"^\s*\d{2}\s+学科门类[：:]\s*(\S+)", line):
                group, category = match[1], ""
            if match := re.match(r"^\s*\d{4}\s+([^\d\s].*?)\s*$", line):
                category = match[1]
            if match := re.match(r"^\s*(\d{6,7}[TK]*)\s+(\S.*?)\s*$", line):
                code, label = match.groups()
                name = label.split("（注")[0].strip()
                rows.append([code, name, group, category or group, page_no])
                if old := re.search(r"原专业代码为\s*(\d{6,7}[TK]*)", label):
                    aliases.append([old[1], name, code, "目录明确调整专业代码"])
    return rows, aliases


def vocational(path):
    rows = {}
    for table in tables(path):
        group = category = ""
        for row in table:
            if len(row) == 1:
                if match := re.fullmatch(r"\d{2}(.+大类)", row[0]):
                    group = match[1]
                if match := re.fullmatch(r"\d{4}(.+类)", row[0]):
                    category = match[1]
            if len(row) != 3 or not row[0].isdigit() or not re.fullmatch(r"\d{6}K?", row[1]):
                continue
            level = {"2":"vocational-bachelor","3":"vocational-bachelor","4":"college","5":"college"}.get(row[1][0])
            if level:
                rows.setdefault(level, []).append([row[1],row[2],group,category,int(row[0])])
    return rows


def legacy(path):
    aliases = []
    for table in tables(path):
        new_code = ""
        for row in table:
            if len(row) < 6:
                continue
            if row[0].isdigit():
                new_code = row[1]
            if re.fullmatch(r"\d{6}K?", new_code) and re.fullmatch(r"\d{6}K?", row[3]):
                aliases.append([row[3], row[4], new_code, row[5]])
    return aliases


def write_rows(name, groups):
    # One record per line keeps individual edits reviewable without inflating the public bundle.
    sections = []
    for key, rows in groups.items():
        records = [json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows]
        sections.append(json.dumps(key) + ": [\n" + ",\n".join(records) + "\n]")
    (OUT / name).write_text("{\n" + ",\n".join(sections) + "\n}\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    root = args.directory
    regular, former = bachelor(root / "moe-majors.pdf")
    groups = {"bachelor": regular, **vocational(root / "voc.docx")}
    for level, expected in [("bachelor",883),("vocational-bachelor",339),("college",811)]:
        rows = groups[level]
        if len(rows) != expected or len({r[0] for r in rows}) != expected:
            raise ValueError(f"{level}: expected {expected} uniquely coded entries, obtained {len(rows)}")
    OUT.mkdir(parents=True, exist_ok=True)
    write_rows("education.json", groups)
    write_rows("former-codes.json", {
        "bachelor": former, "college": legacy(root / "college-alias.docx"),
        "vocational-bachelor": legacy(root / "vb-alias.docx")
    })
    manifest = {filename: {"url": url, "sha256": hashlib.sha256((root / filename).read_bytes()).hexdigest()}
                for filename, url in REFS.items()}
    (OUT / "education-sources.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print({k:len(v) for k,v in groups.items()})


if __name__ == "__main__":
    main()
