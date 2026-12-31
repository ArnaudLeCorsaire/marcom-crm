#!/usr/bin/env python3
"""Sécurité du serveur Domino (konex_server.py) : attaques simulées sur un dossier temporaire, données fictives."""
import http.client
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ok = ko = 0


def T(name, cond, got=""):
    global ok, ko
    if cond:
        ok += 1
    else:
        ko += 1
    print(("ok  " if cond else "KO  ") + name + ("" if cond else "  →  " + str(got)[:300]))


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


class Srv:
    def __init__(self, **env):
        self.dir = tempfile.mkdtemp()
        self.port = free_port()
        e = {k: v for k, v in os.environ.items() if not k.startswith(("DOMINO_", "KONEX_"))}
        e.update(KONEX_DATA_DIR=self.dir, KONEX_MAX_MB="1", KONEX_PORT=str(self.port), **env)
        self.log = open(os.path.join(self.dir, "journal.txt"), "w+")
        self.p = subprocess.Popen([sys.executable, str(ROOT / "konex_server.py")], env=e, stdout=self.log, stderr=self.log)
        for _ in range(60):
            try:
                socket.create_connection(("127.0.0.1", self.port), timeout=1).close()
                break
            except OSError:
                time.sleep(.1)

    def rq(self, m, u, body=None, user=None, **h):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        hd = {k.replace("_", "-"): v for k, v in h.items()}
        if user:
            hd["domino-username"] = user
        c.request(m, u, body, hd)
        r = c.getresponse()
        b = r.read()
        self.h = {k.lower(): v for k, v in r.getheaders()}
        c.close()
        return r.status, b

    def raw(self, data, wait=5):
        k = socket.create_connection(("127.0.0.1", self.port), timeout=wait)
        k.sendall(data)
        out = b""
        try:
            while True:
                b = k.recv(4096)
                if not b:
                    break
                out += b
        except OSError:
            out += b"<ouvert>"
        k.close()
        return out

    def stop(self):
        self.p.terminate()
        self.p.wait()
        self.log.close()
        shutil.rmtree(self.dir, ignore_errors=True)


# ---------- hors Domino ----------
s = Srv()
try:
    ips = [x for x in subprocess.run(["hostname", "-I"], capture_output=True, text=True).stdout.split() if ":" not in x]
    seen = False
    for ip in ips[:1]:
        try:
            socket.create_connection((ip, s.port), timeout=2).close()
            seen = True
        except OSError:
            pass
    T("hors Domino : n'écoute que ce poste", not seen)
    T("hors Domino : l'en-tête domino-username est ignoré", json.loads(s.rq("GET", "/api/info", user="alice")[1])["user"] == "local")
    T("nom d'hôte détourné (DNS rebinding) refusé", s.rq("GET", "/api/info", Host="evil.example:80")[0] == 403)
    T("page aussi refusée sous un autre nom d'hôte", s.rq("GET", "/", Host="evil.example")[0] == 403)
    T("localhost accepté", s.rq("GET", "/api/info", Host="localhost:%d" % s.port)[0] == 200)
    st, html = s.rq("GET", "/")
    csp = s.h.get("content-security-policy", "")
    T("page : politique de sécurité en en-tête, cadre limité à ce site", st == 200 and "frame-ancestors 'self'" in csp and "connect-src 'self'" in csp, csp)
    T("page : pas de script libre", "'unsafe-inline'" not in re.search(r"script-src ([^;]*)", csp).group(1), csp[:200])
    T("page : en-têtes de protection", s.h.get("x-content-type-options") == "nosniff" and "camera=()" in s.h.get("permissions-policy", "") and s.h.get("referrer-policy") == "no-referrer", s.h)
    T("version de Python non annoncée", "Python" not in s.h.get("server", ""), s.h.get("server"))
finally:
    s.stop()

# ---------- sur Domino, sans liste d'administrateurs ----------
s = Srv(DOMINO_RUN_ID="r1")
try:
    A, B = "alice", "bob"
    T("Domino : identité transmise par Domino", json.loads(s.rq("GET", "/api/info", user=A)[1])["user"] == A)
    T("Domino : l'affichage dans le cadre de Domino reste possible", s.rq("GET", "/")[0] == 200 and "frame-ancestors" not in s.h["content-security-policy"], s.h)
    # autre site
    X = {"Sec_Fetch_Site": "cross-site", "Origin": "https://evil.example"}
    for m, u in (("POST", "/api/mkdir/exports/pirate"), ("PUT", "/api/kv/m/vault"), ("DELETE", "/api/kv/m"), ("GET", "/api/ls/exports")):
        T("appel d'un autre site refusé : %s" % m, s.rq(m, u, b"" if m != "GET" else None, A, **X)[0] == 403)
    T("autre site refusé aussi par l'origine seule", s.rq("POST", "/api/mkdir/exports/p", b"", A, Origin="https://evil.example")[0] == 403)
    T("même site accepté", s.rq("PUT", "/api/kv/m/v0", b"x", A, Sec_Fetch_Site="same-origin", Origin="https://domino.exemple")[0] == 200)
    # cloisonnement
    s.rq("PUT", "/api/kv/m/vault", b"secret-alice", A)
    T("espaces séparés", s.rq("GET", "/api/kv/m/vault", user=B)[0] == 404 and s.rq("GET", "/api/kv/m/vault", user=A)[1] == b"secret-alice")
    s.rq("PUT", "/api/kv/m/v", b"un", "jean dupont")
    T("deux noms proches n'ont jamais le même espace", s.rq("GET", "/api/kv/m/v", user="jean_dupont")[0] == 404 and s.rq("GET", "/api/kv/m/v", user="jean dupont")[1] == b"un")
    os.makedirs(s.dir + "/espaces/marie/m")
    Path(s.dir + "/espaces/marie/m/vault.json").write_text("ancien")
    T("un espace d'avant la mise à jour est retrouvé", s.rq("GET", "/api/kv/m/vault", user="marie")[1] == b"ancien")
    s.rq("PUT", "/api/fs/exports/liste.xlsx", b"clair", A)
    T("exports : chacun ne voit que les siens", s.rq("GET", "/api/fs/exports/liste.xlsx", user=B)[0] == 404 and s.rq("GET", "/api/fs/exports/liste.xlsx", user=A)[1] == b"clair"
      and b"liste" not in s.rq("GET", "/api/ls/exports", user=B)[1])
    T("exports : un fichier déposé se télécharge, ne s'ouvre pas dans la page", s.rq("GET", "/api/fs/exports/liste.xlsx", user=A)[0] == 200 and s.h["content-disposition"] == "attachment" and "sandbox" in s.h["content-security-policy"])
    # contributions
    T("contribution : créée", s.rq("PUT", "/api/fs/base/contributions/u1.mcj", b"a", A)[0] == 200)
    T("contribution : un autre ne peut ni l'écraser ni l'effacer", s.rq("PUT", "/api/fs/base/contributions/u1.mcj", b"b", B)[0] == 403 and s.rq("DELETE", "/api/fs/base/contributions/u1.mcj", user=B)[0] == 403)
    T("contribution : même en jouant sur l'écriture du chemin", s.rq("PUT", "/api/fs/base/./contributions//u1.mcj", b"b", B)[0] == 403)
    T("contribution : l'auteur la met à jour, les autres la lisent", s.rq("PUT", "/api/fs/base/contributions/u1.mcj", b"a2", A)[0] == 200 and s.rq("GET", "/api/fs/base/contributions/u1.mcj", user=B)[1] == b"a2")
    # versions de la base
    for v in (b"v1", b"v2", b"v3"):
        s.rq("PUT", "/api/fs/base/edition.mcb", v, A)
    s.rq("DELETE", "/api/fs/base/edition.mcb", user=B)
    kept = sorted(x.read_bytes() for x in Path(s.dir, "versions").iterdir() if x.is_file())
    T("base effacée ou écrasée : les versions précédentes restent sur le disque", kept == [b"v1", b"v2", b"v3"], kept)
    T("versions hors de portée de l'application", s.rq("GET", "/api/ls/versions", user=A)[0] == 403)
    T("un dossier principal ne s'efface pas", s.rq("DELETE", "/api/fs/exports", user=A)[0] == 403 and s.rq("DELETE", "/api/fs/base/", user=A)[0] == 403)
    # chemins
    bad = ["/api/fs/master/../espaces/alice/m/vault.json", "/api/fs/master/%2e%2e/%2e%2e/etc/passwd", "/api/fs/espaces/alice/m/vault.json", "/api/ls/espaces",
           "/api/fs/master/..%2f..%2fetc%2fpasswd", "/api/kv/..%2falice/vault", "/api/fs/master/..%5c..%5cx", "/api/fs/master/C:%5cx", "/api/fs/master/~root", "/api/fs/master/a%00b", "/api/fs/exports/a%0d%0aX:1"]
    res = {u: s.rq("GET", u, user=B)[0] for u in bad}
    T("chemins détournés refusés", all(v in (403, 404) for v in res.values()), res)
    os.symlink("/etc", s.dir + "/master/lien")
    T("lien vers l'extérieur refusé", s.rq("GET", "/api/fs/master/lien/passwd", user=B)[0] == 403)
    T("écriture hors des dossiers refusée", s.rq("PUT", "/api/fs/exports/../../x.txt", b"x", B)[0] == 403 and not os.path.exists(os.path.dirname(s.dir) + "/x.txt"))
    # requêtes malformées
    H = b" HTTP/1.1\r\nHost: localhost\r\n"
    for n, h in (("négative", b"Content-Length: -1"), ("illisible", b"Content-Length: abc"), ("double", b"Content-Length: 1\r\nContent-Length: 2"), ("par morceaux", b"Transfer-Encoding: chunked")):
        r = s.raw(b"PUT /api/kv/a/b" + H + h + b"\r\n\r\nGET /api/info" + H + b"\r\n")
        T("taille %s : refusée et connexion fermée" % n, r.startswith(b"HTTP/1.1 400") and r.count(b"HTTP/1.1") == 1 and not r.endswith(b"<ouvert>"), r[:200])
    r = s.raw(b"PUT /api/kv/a/gros" + H + b"Content-Length: 99999999999\r\n\r\n")
    T("envoi trop gros : refusé sans lire le contenu", r.startswith(b"HTTP/1.1 413"), r[:100])
    r = s.raw(b"PUT /api/fs/base/contributions/u1.mcj" + H + b"Content-Length: 3\r\n\r\nabcGET /api/info" + H + b"Connection: close\r\n\r\n")
    T("refus avant lecture : la connexion ne ressert pas", r.count(b"HTTP/1.1") == 1, r[:200])
    st, b = s.rq("PUT", "/api/kv/m/" + "k" * 400, b"x", A)
    T("nom trop long : refus net, sans chemin interne", st == 400 and s.dir.encode() not in b, (st, b))
    k = socket.create_connection(("127.0.0.1", s.port))
    k.sendall(b"PUT /api/kv/m/coupe" + H + b"domino-username: alice\r\nContent-Length: 500\r\n\r\nabc")
    k.close()
    time.sleep(.3)
    T("envoi interrompu : rien n'est enregistré", s.rq("GET", "/api/kv/m/coupe", user=A)[0] == 404 and not [x for x in Path(s.dir).rglob(".tmp-*")])
    # charge
    idle = [socket.create_connection(("127.0.0.1", s.port)) for _ in range(120)]
    t = time.time()
    T("120 connexions muettes : le serveur répond toujours", s.rq("GET", "/api/info", user=A)[0] == 200 and time.time() - t < 3)
    [x.close() for x in idle]
    res = []
    th = [threading.Thread(target=lambda i=i: res.append(s.rq("PUT", "/api/kv/m/c", (b"%d" % (i % 10)) * 200000, A)[0])) for i in range(20)]
    [x.start() for x in th]
    [x.join() for x in th]
    v = s.rq("GET", "/api/kv/m/c", user=A)[1]
    T("20 écritures simultanées : contenu entier", set(res) == {200} and len(v) == 200000 and len(set(v)) == 1, (set(res), len(v)))
finally:
    s.stop()

# ---------- administrateurs déclarés ----------
s = Srv(DOMINO_RUN_ID="r1", KONEX_ADMINS="chef, adjointe", KONEX_FRAME_ANCESTORS="https://domino.exemple")
try:
    Path(s.dir, "master", "m.xlsx").write_bytes(b"clair")
    T("administrateurs déclarés : la base n'est publiée que par eux", s.rq("PUT", "/api/fs/base/edition.mcb", b"x", "alice")[0] == 403 and s.rq("PUT", "/api/fs/base/edition.mcb", b"x", "Chef")[0] == 200
      and s.rq("DELETE", "/api/fs/base/edition.mcb", user="alice")[0] == 403 and s.rq("PUT", "/api/fs/base/marcom-equipe.json", b"x", "alice")[0] == 403)
    T("administrateurs déclarés : master file en clair réservée", s.rq("GET", "/api/fs/master/m.xlsx", user="alice")[0] == 403 and s.rq("GET", "/api/ls/master", user="alice")[0] == 403 and s.rq("GET", "/api/fs/master/m.xlsx", user="adjointe")[0] == 200)
    T("un utilisateur standard lit la base et contribue", s.rq("GET", "/api/fs/base/edition.mcb", user="alice")[1] == b"x" and s.rq("POST", "/api/mkdir/base/contributions", b"", "alice")[0] == 200
      and s.rq("PUT", "/api/fs/base/contributions/a.mcj", b"x", "alice")[0] == 200 and s.rq("PUT", "/api/fs/base/konex-fichiers/a.kxf", b"x", "alice")[0] == 200)
    s.rq("GET", "/")
    T("cadre limité au site déclaré", "frame-ancestors https://domino.exemple" in s.h["content-security-policy"])
finally:
    s.stop()

print("\n%d ok, %d KO" % (ok, ko))
sys.exit(1 if ko else 0)
