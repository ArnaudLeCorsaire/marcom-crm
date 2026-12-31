#!/usr/bin/env python3
"""
Politique de sécurité de Konex.html : seuls les scripts du fichier officiel peuvent s'exécuter.

La page annonce l'empreinte (SHA-256) de chacun de ses scripts. Le navigateur refuse tout le reste : un texte piégé
venu d'un fichier Excel, d'une sauvegarde ou de la base partagée ne peut plus lancer de code.

À lancer après TOUTE modification de Konex.html, sinon la page ne démarre plus :
    python3 tools/csp.py            met les empreintes à jour
    python3 tools/csp.py --check    vérifie seulement (code de sortie 1 si elles ne correspondent pas)
"""
import base64
import hashlib
import re
import sys
from pathlib import Path

FILE = Path(__file__).resolve().parent.parent / "Konex.html"
OPEN = '<script type="text/plain" id="mmbSrc">'
CSP = re.compile(r"(<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src )[^;]*(;)")


def sha(code):
    return "'sha256-%s'" % base64.b64encode(hashlib.sha256(code.encode("utf-8")).digest()).decode()


def scripts(html):
    return re.findall(r"<script>(.*?)</script>", html, re.S)


def update(html):
    i = html.index(OPEN) + len(OPEN)
    j = html.index("</script>", i)
    head, inner, tail = html[:i], html[i:j], html[j:]
    # le module « Importer et contrôler » est rangé dans la page, avec ses balises de fin protégées
    mod = [sha(x) for x in scripts(inner.replace("<\\/script", "</script"))]
    page = [sha(x) for x in scripts(head) + scripts(tail)]
    assert mod and page
    # le module hérite aussi de la politique de la page : ses empreintes figurent dans les deux
    head, n = CSP.subn(lambda m: m.group(1) + " ".join(page + mod) + m.group(2), head, count=1)
    inner, k = CSP.subn(lambda m: m.group(1) + " ".join(mod) + m.group(2), inner, count=1)
    assert n == 1 and k == 1, "politique de sécurité introuvable"
    return head + inner + tail


def main():
    old = FILE.read_bytes().decode("utf-8")
    new = update(old.replace("\r\n", "\n"))
    if new == old:
        print("Empreintes à jour.")
        return 0
    if "--check" in sys.argv:
        print("Empreintes PÉRIMÉES : lancez « python3 tools/csp.py ».")
        return 1
    FILE.write_bytes(new.encode("utf-8"))
    print("Empreintes mises à jour.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
