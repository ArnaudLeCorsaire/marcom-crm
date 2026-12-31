"""Fichiers piégés (fictifs) pour tests/security-test.js : python3 make-hostile.py <dossier>"""
import struct, sys, zipfile
from pathlib import Path

D = Path(sys.argv[1]); D.mkdir(parents=True, exist_ok=True)
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"


def xlsx(name, sheet, copies=1):
    z = zipfile.ZipFile(D / name, "w", zipfile.ZIP_DEFLATED, compresslevel=6)
    z.writestr("_rels/.rels", '<Relationships><Relationship Id="r1" Type="x/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    z.writestr("xl/workbook.xml", '<workbook xmlns:r="%s"><sheets>%s</sheets></workbook>' % (R, "".join('<sheet name="F%d" sheetId="%d" r:id="rId1"/>' % (i, i + 1) for i in range(copies))))
    z.writestr("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Type="x/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
    with z.open("xl/worksheets/sheet1.xml", "w", force_zip64=True) as f:
        for part in sheet:
            f.write(part)
    z.close()


blank = b" " * (1 << 20)
xlsx("bombe.xlsx", [b"<worksheet><sheetData>"] + [blank] * 700 + [b"</sheetData></worksheet>"])
xlsx("feuilles.xlsx", [b"<worksheet><sheetData>"] + [blank] * 100 + [b"</sheetData></worksheet>"], copies=40)
xlsx("colonne.xlsx", [b'<worksheet><sheetData><row r="1"><c r="ZZZZZZ1" t="inlineStr"><is><t>x</t></is></c></row></sheetData></worksheet>'])
ent = '<!DOCTYPE x [<!ENTITY a0 "AAAAAAAAAA">' + "".join('<!ENTITY a%d "%s">' % (i + 1, ("&a%d;" % i) * 10) for i in range(9)) + "]>"
xlsx("entites.xlsx", [(ent + '<worksheet><sheetData><row r="1"><c t="inlineStr"><is><t>&a9;</t></is></c></row></sheetData></worksheet>').encode()])

# tableau de 60 000 lignes dont une seule est très large
(D / "large.csv").write_text(";".join(["x"] * 3000) + "\n" + "a;b\n" * 60000)
N = 'xmlns:o="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:t="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:x="urn:oasis:names:tc:opendocument:xmlns:text:1.0"'
row = '<t:table-row t:number-rows-repeated="99999999"><t:table-cell t:number-columns-repeated="99999"><x:p>a</x:p></t:table-cell></t:table-row>'
with zipfile.ZipFile(D / "repete.ods", "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("content.xml", "<o:document-content %s><o:body><o:spreadsheet><t:table t:name='F'>%s</t:table></o:spreadsheet></o:body></o:document-content>" % (N, row * 90))


def cfb(name, sector=9, mini=6, nfat=1, difstart=0xFFFFFFFE, ndif=0, cutoff=4096, size=100, first=0xFFFFFFFE, entries=1):
    """conteneur Office 97 : en-tête, table d'allocation (secteur 0), répertoire (secteur 1…)"""
    h = bytearray(512)
    h[:8] = bytes.fromhex("D0CF11E0A1B11AE1")
    struct.pack_into("<HHH", h, 28, 0xFFFE, sector, mini)
    struct.pack_into("<IIIIIIII", h, 44, nfat, 1, 0, cutoff, 0xFFFFFFFE, 0, difstart, ndif)
    struct.pack_into("<109I", h, 76, *([0] + [0xFFFFFFFF] * 108))
    dirs = bytearray()

    def ent(nm, ty, child, start, sz, right=0xFFFFFFFF):
        e = bytearray(128); b = nm.encode("utf-16le") + b"\0\0"
        e[: len(b)] = b
        struct.pack_into("<HBB", e, 64, len(b), ty, 1)
        struct.pack_into("<III", e, 68, 0xFFFFFFFF, right, child)
        struct.pack_into("<II", e, 116, start, sz)
        return e

    dirs += ent("Root Entry", 5, 1, first, size if first != 0xFFFFFFFE else 0)
    for i in range(entries):
        dirs += ent("Workbook" if i == 0 else "S%d" % i, 2, 0xFFFFFFFF, 2, size, i + 2 if i + 1 < entries else 0xFFFFFFFF)
    while len(dirs) % 512:
        dirs += bytes(128)
    nd = len(dirs) // 512
    data = 100
    fat = [0xFFFFFFFD] + [i + 2 for i in range(nd - 1)] + [0xFFFFFFFE]
    fat += [0xFFFFFFFE] * (128 - len(fat))
    # secteur de table qui se pointe lui-même (boucle)
    loop = struct.pack("<128I", *([0xFFFFFFFF] * 127 + [difstart if difstart < 0xFFFFFFF0 else 0]))
    (D / name).write_bytes(bytes(h) + struct.pack("<128I", *fat) + bytes(dirs) + loop + bytes(512 * data))


for ext in ("xls", "msg"):
    cfb("taille." + ext, size=0xFFFFFFF0)                       # flux annoncé à 4 Go
    cfb("mini." + ext, size=0xF0000000, cutoff=0xFFFFFFFF)      # petit flux annoncé à 4 Go
    cfb("secteur." + ext, sector=31)                            # secteur de 2 Go
    cfb("boucle." + ext, nfat=0xFFFFFFF0, difstart=2, ndif=0xFFFFFFF0)  # table qui tourne en rond
    (D / ("tronque." + ext)).write_bytes(bytes.fromhex("D0CF11E0A1B11AE1") + b"\0" * 20)
