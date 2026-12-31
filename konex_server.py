#!/usr/bin/env python3
"""
Konex – serveur pour Domino (ou tout hôte avec un volume persistant).

Il sert Konex.html et range TOUTES les données dans un dossier clair sur la machine,
au lieu du stockage du navigateur et des dossiers choisis à la main :

    <KONEX_DATA_DIR>/
        base-partagee/          base de l'équipe (édition publiée, contributions, documents chiffrés)
        espaces/<utilisateur>/  données de chaque utilisateur (coffres chiffrés, module d'import)
        master/                 déposez ici la master file Excel : Konex la propose à l'import
        exports/                tout ce que Konex exporte (Excel, CSV, .ics…) y est aussi enregistré

Le dossier de données est choisi ainsi :
    1. la variable d'environnement KONEX_DATA_DIR, si elle est définie ;
    2. sinon un dataset Domino nommé « konex » s'il existe
       (/domino/datasets/local/konex ou /mnt/data/konex) ;
    3. sinon ./data à côté de ce fichier (pratique en local, mais NON persistant sur Domino :
       le dossier du projet est remis à zéro à chaque redémarrage de l'app).

Sur Domino, définissez-la dans App Settings → Environment Variables, par exemple :
    KONEX_DATA_DIR=/domino/datasets/local/<votre-dataset>/konex     (projet Domino File System)
    KONEX_DATA_DIR=/mnt/data/<votre-dataset>/konex                   (projet Git)

Les coffres et la base de l'équipe sont chiffrés dans le navigateur (AES-GCM 256) :
le serveur ne voit et n'enregistre que des données chiffrées. Seuls master/ et exports/
contiennent des fichiers en clair (ce sont vos fichiers Excel).

Sécurité (détail dans le README, « Sécurité ») :
    - hors Domino, le serveur n'écoute que ce poste (127.0.0.1) et ignore l'en-tête « domino-username » ;
    - les appels venus d'un autre site sont refusés ;
    - KONEX_ADMINS (facultatif) : seuls ces utilisateurs Domino publient la base et lisent master/ ;
    - chaque contribution n'est modifiable que par l'utilisateur qui l'a créée ;
    - les versions précédentes de la base publiée sont gardées dans versions/ (invisible depuis l'app).

Aucune dépendance : Python 3.8+ (bibliothèque standard).
"""
import base64
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

APP_DIR = Path(__file__).resolve().parent
HTML_FILE = Path(os.environ.get("KONEX_HTML", APP_DIR / "Konex.html"))
MAX_BODY = int(os.environ.get("KONEX_MAX_MB", "300")) * 1024 * 1024
DATASET_CANDIDATES = ["/domino/datasets/local/konex", "/domino/datasets/konex", "/mnt/data/konex"]


def pick_data_dir():
    env = os.environ.get("KONEX_DATA_DIR", "").strip()
    if env:
        return Path(env).expanduser(), "KONEX_DATA_DIR"
    for c in DATASET_CANDIDATES:
        if Path(c).is_dir():
            return Path(c), "dataset"
    return APP_DIR / "data", "defaut"


DATA_DIR, DATA_SRC = pick_data_dir()
AREAS = {"base": "base-partagee", "master": "master", "exports": "exports"}


def is_persistent(p: Path) -> bool:
    s = str(p.resolve())
    if os.environ.get("KONEX_PERSISTENT", "").lower() in ("1", "true", "oui", "yes"):
        return True
    if s.startswith(("/domino/datasets", "/mnt/data", "/mnt/imported", "/domino/edv")):
        return True
    # hors Domino (poste local, serveur classique) : on considère le disque comme persistant
    return not (os.environ.get("DOMINO_RUN_ID") or os.environ.get("DOMINO_PROJECT_NAME"))


def env_list(name):
    return {x.strip().lower() for x in re.split(r"[,;\s]+", os.environ.get(name, "")) if x.strip()}


def env_on(name):
    return os.environ.get(name, "").strip().lower() in ("1", "true", "oui", "yes")


PERSISTENT = is_persistent(DATA_DIR)
ON_DOMINO = any(k.startswith("DOMINO_") for k in os.environ)  # Domino définit toujours DOMINO_RUN_ID, DOMINO_PROJECT_NAME…
# l'en-tête « domino-username » n'est fiable que si un proxy de confiance le pose : Domino, ou KONEX_TRUST_PROXY=1
TRUST_PROXY = ON_DOMINO or env_on("KONEX_TRUST_PROXY")
ADMINS = env_list("KONEX_ADMINS")
ALLOWED_HOSTS = env_list("KONEX_ALLOWED_HOSTS")
LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]"}
# sites autorisés à afficher Konex dans un cadre ; sur Domino, l'app est affichée dans un cadre par Domino lui-même
FRAME = re.sub(r"[^\w:/.*' -]", "", os.environ.get("KONEX_FRAME_ANCESTORS", "").strip()) or ("" if ON_DOMINO else "'self'")
CHUNK = 1 << 20
MIN_FREE = 100 * 1024 * 1024  # espace disque toujours laissé libre
KEEP = 10                     # versions gardées de chaque fichier de la base
MAX_CONN = 400                # connexions ouvertes en même temps (un navigateur en garde jusqu'à 6)
LOCKS = [threading.Lock() for _ in range(256)]  # nombre fixe : une rafale de noms ne remplit pas la mémoire


def lock_for(path: Path):
    return LOCKS[int.from_bytes(hashlib.sha256(str(path).encode("utf-8", "replace")).digest()[:2], "big") % len(LOCKS)]


class TooBig(ValueError):
    pass


class BadRequest(ValueError):
    pass


class DiskFull(OSError):
    pass


def safe_name(s: str) -> str:
    """Nom d'utilisateur → nom de dossier sûr."""
    s = re.sub(r"[^A-Za-z0-9._@-]+", "_", s or "").strip("._")
    return s[:80] or "local"


def resolve_in(root: Path, rel: str) -> Path:
    """Chemin relatif → chemin absolu, toujours à l'intérieur de root."""
    parts = [p for p in rel.split("/") if p not in ("", ".")]
    for p in parts:
        if p == ".." or p.startswith("~") or re.search(r"[\x00-\x1f\x7f\\:]", p):
            raise PermissionError(rel)
        if len(p.encode("utf-8", "replace")) > 240:
            raise BadRequest("nom trop long")
    full = root.joinpath(*parts) if parts else root
    full_r = full.resolve()
    root_r = root.resolve()
    if full_r != root_r and root_r not in full_r.parents:
        raise PermissionError(rel)
    return full


def replace_file(tmp: str, path: Path, keep=False):
    """Met un fichier déjà écrit à sa place, d'un seul coup ; l'ancien contenu est gardé si demandé."""
    with lock_for(path):
        if keep:
            keep_version(path)
        os.replace(tmp, path)


def keep_version(path: Path):
    """Copie de l'ancienne version d'un fichier de la base, hors de portée de l'application."""
    try:
        if not path.is_file() or not path.stat().st_size:
            return
        d = DATA_DIR / "versions"
        d.mkdir(parents=True, exist_ok=True)
        base = quote(path.relative_to(DATA_DIR / AREAS["base"]).as_posix(), safe="")
        n = time.strftime("%Y%m%d-%H%M%S")
        shutil.copy2(path, d / ("%s.%s-%03d" % (base, n, int(time.time() * 1000) % 1000)))
        for old in sorted(x for x in d.iterdir() if x.name.rpartition(".")[0] == base)[:-KEEP]:
            old.unlink()
    except (OSError, ValueError) as e:
        sys.stderr.write("Konex : version non gardée (%s)\n" % e)


def key_file(key: str) -> str:
    n = quote(key, safe="") + ".json"
    if len(n) > 240:
        raise BadRequest("clé trop longue")
    return n


def user_space(raw: str) -> str:
    """Dossier d'un utilisateur. Deux noms différents n'aboutissent jamais au même dossier : le premier arrivé
    garde le nom simple (les espaces existants restent où ils sont), l'autre reçoit un suffixe tiré de son nom."""
    name = safe_name(raw)
    root = DATA_DIR / "espaces"
    d = root / name
    mark = d / ".proprietaire"
    with lock_for(mark):
        try:
            owner = mark.read_text(encoding="utf-8")
        except FileNotFoundError:
            d.mkdir(parents=True, exist_ok=True)
            mark.write_text(raw, encoding="utf-8")
            owner = raw
    return name if owner == raw else name[:60] + "~" + hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def claim(rel: str, raw: str) -> bool:
    """Contribution : le premier qui l'écrit en devient propriétaire, les autres ne peuvent plus la modifier."""
    m = DATA_DIR / "versions" / "proprietaires" / hashlib.sha256(rel.encode("utf-8")).hexdigest()
    with lock_for(m):
        try:
            return m.read_text(encoding="utf-8") == raw
        except FileNotFoundError:
            m.parent.mkdir(parents=True, exist_ok=True)
            m.write_text(raw, encoding="utf-8")
            return True


def name_only(path: str) -> str:
    """Adresse sans caractères de contrôle, pour le journal."""
    return re.sub(r"[^\x20-\x7e]", "?", path)[:200]


def mtime_ms(p: Path) -> int:
    return int(p.stat().st_mtime * 1000)


class Handler(BaseHTTPRequestHandler):
    server_version = "Konex"
    sys_version = ""
    protocol_version = "HTTP/1.1"
    timeout = 30  # une connexion muette est fermée : elle n'occupe pas le serveur

    # ---------- utilitaires ----------
    def log_message(self, fmt, *args):
        if os.environ.get("KONEX_LOG"):
            sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def raw_user(self) -> str:
        # Domino transmet l'identité de la personne connectée dans l'en-tête « domino-username ».
        # Hors Domino, n'importe quel programme pourrait l'écrire : il est ignoré.
        u = (self.headers.get("domino-username") or "").strip() if TRUST_PROXY else ""
        u = u or os.environ.get("KONEX_USER") or "local"
        return "anonyme" if u.lower() == "anonymous" else u[:200]

    def user(self) -> str:
        return user_space(self.raw_user())

    def is_admin(self) -> bool:
        return not ADMINS or self.raw_user().lower() in ADMINS

    def guard(self, api) -> bool:
        """Refuse les appels venus d'un autre site et, hors proxy, les noms d'hôte détournés vers ce poste."""
        if not TRUST_PROXY:
            host = (self.headers.get("Host") or "").strip().lower()
            name = re.sub(r":\d+$", "", host)
            bound = os.environ.get("KONEX_HOST", "")
            if name not in LOCAL_HOSTS | ALLOWED_HOSTS and not (bound and name == bound.lower()):
                self.err(403, "hôte refusé")
                return False
        if api:
            site = (self.headers.get("Sec-Fetch-Site") or "").lower()
            origin = self.headers.get("Origin")
            bad = site not in ("", "same-origin", "none")
            if not site and origin:  # navigateur sans Sec-Fetch-Site : on compare l'origine
                hosts = {(self.headers.get(h) or "").split(",")[0].strip().lower() for h in ("Host", "X-Forwarded-Host")}
                bad = urlsplit(origin).netloc.lower() not in hosts
            if bad:
                self.err(403, "origine refusée")
                return False
        return True

    def fail(self, e):
        """Erreur → réponse sans détail interne (chemins, traces) ; le détail reste dans le journal du serveur."""
        if isinstance(e, PermissionError):
            return self.err(403, "refusé")
        if isinstance(e, TooBig):
            return self.err(413, "trop volumineux")
        if isinstance(e, BadRequest):
            return self.err(400, str(e))
        if isinstance(e, DiskFull):
            return self.err(507, "espace disque insuffisant")
        if isinstance(e, (ConnectionError, TimeoutError)):
            self.close_connection = True
            return None
        sys.stderr.write("Konex : %s %s : %r\n" % (self.command, name_only(self.path), e))
        return self.err(500, "erreur du serveur")

    def send(self, code, body=b"", ctype="application/json; charset=utf-8", extra=None):
        if isinstance(body, (dict, list)):
            body = json.dumps(body, ensure_ascii=False).encode("utf-8")
        elif isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), hid=()")
        if not (extra and "Content-Security-Policy" in extra):
            self.send_header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; sandbox")
        if self.close_connection:
            self.send_header("Connection", "close")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def err(self, code, msg):
        if self.command not in ("GET", "HEAD") and not getattr(self, "consumed", False):
            self.close_connection = True  # le contenu n'a pas été lu : la connexion ne peut pas resservir
        self.send(code, {"error": msg})

    def length(self) -> int:
        """Taille annoncée du contenu ; tout ce qui est ambigu est refusé et la connexion fermée."""
        if self.headers.get("Transfer-Encoding"):
            raise BadRequest("envoi par morceaux non accepté")
        v = self.headers.get_all("Content-Length") or ["0"]
        if len(v) != 1 or not re.fullmatch(r"[0-9]{1,15}", v[0].strip()):
            raise BadRequest("taille invalide")
        n = int(v[0])
        if n > MAX_BODY:
            raise TooBig()
        return n

    def drop_body(self):
        if self.length() > 65536:
            raise TooBig()
        self.rfile.read(self.length())
        self.consumed = True

    def store(self, path: Path, keep=False):
        """Contenu reçu → fichier, par morceaux (jamais tout en mémoire), mis en place d'un seul coup à la fin."""
        n = self.length()
        path.parent.mkdir(parents=True, exist_ok=True)
        if shutil.disk_usage(path.parent).free < n + MIN_FREE:
            raise DiskFull()
        fd, tmp = tempfile.mkstemp(prefix=".tmp-", dir=str(path.parent))
        try:
            with os.fdopen(fd, "wb") as f:
                left = n
                while left:
                    b = self.rfile.read(min(CHUNK, left))
                    if not b:
                        raise ConnectionError("envoi interrompu")
                    f.write(b)
                    left -= len(b)
                self.consumed = True
                f.flush()
                os.fsync(f.fileno())
            replace_file(tmp, path, keep)
        except BaseException:
            try:
                os.unlink(tmp)
            except OSError:
                pass
            raise

    def route(self):
        """Chemin sans le préfixe éventuel ajouté par le proxy Domino : on cherche « /api/ »."""
        path = urlsplit(self.path).path
        i = path.find("/api/")
        if i < 0:
            return None, []
        rest = path[i + 5:]
        parts = rest.split("/", 1)
        return parts[0], [unquote(parts[1])] if len(parts) > 1 else []

    def area_path(self, rel: str):
        area, _, sub = rel.partition("/")
        if area not in AREAS:
            raise PermissionError(area)
        parts = [p for p in sub.split("/") if p not in ("", ".")]
        write = self.command not in ("GET", "HEAD")
        if area == "master" and not self.is_admin():
            raise PermissionError(rel)  # la master file est en clair : réservée aux administrateurs déclarés
        if area == "base" and write and not self.is_admin():
            # un utilisateur standard n'écrit que ses contributions et des documents, jamais l'édition publiée
            if not parts or parts[0] not in ("contributions", "konex-fichiers"):
                raise PermissionError(rel)
        root = DATA_DIR / AREAS[area]
        if area == "exports":
            root = root / self.user()  # les exports sont en clair : chacun ne voit que les siens
        p = resolve_in(root, sub)
        if area == "base" and write and len(parts) == 2 and parts[0] == "contributions" and not p.is_dir():
            if not claim("/".join(parts), self.raw_user()):
                raise PermissionError(rel)
        return p

    def kv_root(self) -> Path:
        return DATA_DIR / "espaces" / self.user()

    # ---------- page ----------
    def serve_page(self):
        try:
            html = HTML_FILE.read_text(encoding="utf-8")
        except OSError:
            sys.stderr.write("Konex : page introuvable (%s)\n" % HTML_FILE)
            return self.err(500, "Konex.html introuvable")
        script = "window.KONEX_SERVER=%s;" % json.dumps(self.info(), ensure_ascii=False).replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
        # la page n'exécute que les scripts dont l'empreinte est annoncée : on ajoute celle de ce réglage
        sha = "'sha256-%s'" % base64.b64encode(hashlib.sha256(script.encode("utf-8")).digest()).decode()
        # elle n'appelle que ce serveur (et rien d'autre)
        head, sep, rest = html.partition("<title>")
        head = head.replace("connect-src 'none'", "connect-src 'self'")
        if "script-src 'unsafe-inline'" not in head:
            head = head.replace("script-src ", "script-src %s " % sha)
        html = head + "<script>" + script + "</script>" + sep + rest
        m = re.search(r'http-equiv="Content-Security-Policy" content="([^"]+)"', head)
        csp = (m.group(1) if m else "default-src 'none'") + ("; frame-ancestors " + FRAME if FRAME else "")
        self.send(200, html, "text/html; charset=utf-8", {"Content-Security-Policy": csp, "Cross-Origin-Opener-Policy": "same-origin"})

    def info(self):
        me = self.user()
        return {
            "on": True,
            "dataDir": str(DATA_DIR),
            "source": DATA_SRC,
            "persistent": PERSISTENT,
            "user": me,
            "admin": self.is_admin(),
            "dirs": {**{k: str(DATA_DIR / v) for k, v in AREAS.items()}, "exports": str(DATA_DIR / "exports" / me),
                     "espaces": str(DATA_DIR / "espaces" / me)},
            "domino": ON_DOMINO,
        }

    # ---------- verbes ----------
    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        self.consumed = True
        try:
            name, args = self.route()
            if not self.guard(name is not None):
                return None
            arg = args[0] if args else ""
            if name is None:
                return self.serve_page()
            if name == "info":
                return self.send(200, self.info())
            if name == "kv":
                return self.kv_get(arg)
            if name == "ls":
                return self.fs_ls(arg)
            if name == "fs":
                return self.fs_get(arg)
            return self.err(404, "inconnu")
        except Exception as e:
            return self.fail(e)

    def write_call(self, fn):
        self.consumed = False
        try:
            name, args = self.route()
            if not self.guard(True):
                return None
            return fn(name, args[0] if args else "")
        except Exception as e:
            return self.fail(e)

    def do_PUT(self):
        return self.write_call(self.api_put)

    def do_POST(self):
        return self.write_call(self.api_post)

    def do_DELETE(self):
        return self.write_call(self.api_delete)

    def kv_file(self, arg):
        db, _, key = arg.partition("/")
        if not db:
            raise BadRequest("clé manquante")
        return resolve_in(self.kv_root(), safe_name(db)), key

    def api_put(self, name, arg):
        if name == "kv":
            d, key = self.kv_file(arg)
            if not key:
                return self.err(400, "clé manquante")
            self.store(d / key_file(key))
            return self.send(200, {"ok": True})
        if name == "fs":
            p = self.area_path(arg)
            if p.is_dir():
                return self.err(409, "c'est un dossier")
            self.store(p, keep=self.kept(arg))
            return self.send(200, {"ok": True, "mtime": mtime_ms(p)})
        return self.err(404, "inconnu")

    @staticmethod
    def kept(arg):
        """L'édition publiée, la clé d'équipe et les comptes : l'ancienne version est gardée."""
        return arg.startswith("base/") and len([x for x in arg.split("/") if x]) == 2

    def api_post(self, name, arg):
        self.drop_body()
        if name == "mkdir":
            p = self.area_path(arg)
            if p.exists() and not p.is_dir():
                return self.err(409, "c'est un fichier")
            p.mkdir(parents=True, exist_ok=True)
            return self.send(200, {"ok": True})
        return self.err(404, "inconnu")

    def api_delete(self, name, arg):
        self.drop_body()
        if name == "kv":
            d, key = self.kv_file(arg)
            if key:
                f = d / key_file(key)
                with lock_for(f):
                    if f.exists():
                        f.unlink()
            elif d.is_dir():
                for f in d.glob("*.json"):
                    f.unlink()
            return self.send(200, {"ok": True})
        if name == "fs":
            if not arg.partition("/")[2].strip("/."):
                raise PermissionError(arg)  # jamais un dossier principal
            p = self.area_path(arg)
            if p.is_file():
                with lock_for(p):
                    if arg.startswith("base/"):
                        keep_version(p)
                    p.unlink()
            elif p.is_dir():
                try:
                    p.rmdir()
                except OSError:
                    return self.err(409, "dossier non vide")
            return self.send(200, {"ok": True})
        return self.err(404, "inconnu")

    # ---------- espaces (remplace le stockage du navigateur) ----------
    def kv_get(self, rel):
        db, _, key = rel.partition("/")
        root = self.kv_root()
        if not db:
            dbs = sorted(p.name for p in root.iterdir() if p.is_dir()) if root.is_dir() else []
            return self.send(200, {"dbs": dbs})
        d = resolve_in(root, safe_name(db))
        if not key:
            keys = sorted(unquote(f.name[:-5]) for f in d.glob("*.json")) if d.is_dir() else []
            return self.send(200, {"keys": keys, "exists": d.is_dir()})
        f = d / key_file(key)
        if not f.is_file():
            return self.err(404, "absent")
        return self.send(200, f.read_bytes())

    # ---------- fichiers (base partagée, master, exports) ----------
    def fs_ls(self, rel):
        p = self.area_path(rel)
        if rel.strip("/") == "exports":
            p.mkdir(parents=True, exist_ok=True)
        if not p.is_dir():
            return self.err(404, "absent")
        out = []
        for c in sorted(p.iterdir(), key=lambda x: x.name.lower()):
            if c.name.startswith(".tmp-"):
                continue
            st = c.stat()
            out.append({"name": c.name, "kind": "directory" if c.is_dir() else "file",
                        "size": st.st_size, "mtime": int(st.st_mtime * 1000)})
        return self.send(200, {"entries": out})

    def fs_get(self, rel):
        p = self.area_path(rel)
        if not p.is_file():
            return self.err(404, "absent")
        with lock_for(p):
            data = p.read_bytes()
            mt = mtime_ms(p)
        return self.send(200, data, "application/octet-stream", {"X-Mtime": str(mt), "Content-Disposition": "attachment"})


class Server(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 128
    slots = threading.BoundedSemaphore(MAX_CONN)

    def process_request(self, request, client_address):
        # au-delà de MAX_CONN connexions en cours, la nouvelle est fermée au lieu d'épuiser la machine
        if not self.slots.acquire(timeout=5):
            return self.shutdown_request(request)
        try:
            super().process_request(request, client_address)
        except BaseException:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)):
            super().handle_error(request, client_address)


def main():
    host = os.environ.get("KONEX_HOST", "0.0.0.0" if ON_DOMINO else "127.0.0.1")
    port = int(os.environ.get("KONEX_PORT", os.environ.get("PORT", "8888")))
    try:
        for v in list(AREAS.values()) + ["espaces"]:
            (DATA_DIR / v).mkdir(parents=True, exist_ok=True)
        if os.name == "posix":
            os.chmod(DATA_DIR / "espaces", 0o700)  # les autres comptes de la machine n'y entrent pas
        probe = DATA_DIR / ".ecriture-ok"
        probe.write_text(time.strftime("%Y-%m-%d %H:%M:%S"))
        probe.unlink()
    except OSError as e:
        sys.exit("Konex : impossible d'écrire dans %s (%s). Vérifiez KONEX_DATA_DIR." % (DATA_DIR, e))
    print("Konex : http://%s:%d/" % (host, port))
    print("Konex : données dans %s (%s)%s" % (DATA_DIR, DATA_SRC, "" if PERSISTENT else
          "  ⚠ NON PERSISTANT : définissez KONEX_DATA_DIR vers un dataset Domino"))
    if host not in ("127.0.0.1", "localhost", "::1") and not TRUST_PROXY:
        print("Konex : ⚠ ouvert au réseau sans authentification. Toute personne du réseau accède à cet espace.")
    Server((host, port), Handler).serve_forever()


if __name__ == "__main__":
    main()
