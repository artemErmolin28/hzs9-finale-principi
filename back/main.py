import asyncio, hashlib, hmac, os, re, secrets, time
from datetime import datetime, timedelta, timezone
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from urllib.parse import quote
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import CheckConstraint, and_, or_, text
from sqlalchemy.exc import DataError, IntegrityError
from sqlalchemy.orm import Session, object_session, selectinload
from database import Base, engine, get_db, SessionLocal
import models, posta, schemas, slicnost

# Devet oblasti talenata — isto kao CATEGORIES u front/js/data.js (slug = id na frontu)
OBLASTI = [
    ("it", "IT", "React / Web Dev", "code-xml"),
    ("dizajn", "Dizajn", "UI/UX u Figmi", "pen-tool"),
    ("umetnost", "Umetnost", "Gitara", "palette"),
    ("nauka", "Nauka", "Priprema za prijemni iz matematike", "atom"),
    ("biznis", "Biznis", "Preduzetništvo", "briefcase"),
    ("jezici", "Jezici", "Konverzacijski engleski", "languages"),
    ("sport", "Sport", "Kondicioni trening", "dumbbell"),
    ("zanati", "Zanati", "Elektronika i Arduino", "wrench"),
    ("drustvene", "Društvene nauke", "Istorija", "landmark"),
]

# ---------- Poeni mentora ----------
# Poeni dolaze od rada mentora i od ocena učenika (svaki učenik se broji jednom, poslednjom ocenom).
POENI = {
    "cas": 20,                 # čas 1 na 1 koji je UČENIK potvrdio kao održan
    "ucenik_na_radionici": 10, # svaki učenik koji je ocenio održanu radionicu
    "provera": 50,             # odobren dokaz (GitHub, portfolio, sertifikat); admin može da da i drugačije
    "brz_odgovor": 5,          # signal prihvaćen za manje od 24 h
}
POENI_OCENA = {5: 20, 4: 10, 3: 5, 2: 0, 1: 0}
NOV_MENTOR_LIMIT = 2           # mentor bez dokaza i bez dobrih ocena: najviše ovoliko učenika istovremeno
DOKAZAN_OCENAMA = (3, 4.0)     # 3 ocene sa prosekom bar 4 skidaju ograničenje
NIVOI = [(1500, "Elitni mentor"), (600, "Pro mentor"), (200, "Iskusni mentor"), (0, "Novi mentor")]
MIN_OCENA = 3              # prosek se prikazuje tek od ovoliko ocena
ADMINI = {e.strip().lower() for e in os.getenv("ADMIN_EMAILS", "").split(",") if e.strip()}

SESIJA_TRAJE = timedelta(days=30)   # posle toga se mora ponovo prijaviti
sad = lambda: datetime.now(timezone.utc).replace(tzinfo=None)   # UTC, kao u bazi

Base.metadata.create_all(engine)
with engine.begin() as conn:
    # baza napravljena pre više stilova učenja: stil je bio varchar(20); create_all ne menja postojeće kolone
    if engine.dialect.name == "postgresql":
        conn.execute(text("ALTER TABLE vibe_profili ALTER COLUMN stil TYPE varchar(120)"))
        conn.execute(text("ALTER TABLE vestine ALTER COLUMN teme TYPE varchar(1000)"))  # više užih tema po oblasti
        # nalozi napravljeni pre potvrde emaila važe kao potvrđeni
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS verifikovan boolean NOT NULL DEFAULT true"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS godine integer"))
        conn.execute(text("ALTER TABLE obavestenja ADD COLUMN IF NOT EXISTS poruka_od integer"))
        conn.execute(text("ALTER TABLE vestine ADD COLUMN IF NOT EXISTS dokaz_vrsta varchar(20)"))
        conn.execute(text("ALTER TABLE vestine ADD COLUMN IF NOT EXISTS poeni_dokaz integer"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS uloga varchar(20) NOT NULL DEFAULT 'korisnik'"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS banovan_do timestamp"))
        conn.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS ban_razlog varchar(300)"))
        conn.execute(text("ALTER TABLE termini ADD COLUMN IF NOT EXISTS nacin varchar(20) NOT NULL DEFAULT 'online'"))
        conn.execute(text("ALTER TABLE termini ADD COLUMN IF NOT EXISTS mesto varchar(255) NOT NULL DEFAULT ''"))
        conn.execute(text("ALTER TABLE obavestenja ADD COLUMN IF NOT EXISTS mentorstvo_id integer REFERENCES mentorstva(id) ON DELETE CASCADE"))
        conn.execute(text("ALTER TABLE kursevi ADD COLUMN IF NOT EXISTS vodic text NOT NULL DEFAULT ''"))
        conn.execute(text("ALTER TABLE radionice ADD COLUMN IF NOT EXISTS uputstvo text NOT NULL DEFAULT ''"))
        conn.execute(text("ALTER TABLE signali ADD COLUMN IF NOT EXISTS teme varchar(255) NOT NULL DEFAULT ''"))
        conn.execute(text("ALTER TABLE prijave ADD COLUMN IF NOT EXISTS dokaz text"))
        conn.execute(text("ALTER TABLE obavestenja ADD COLUMN IF NOT EXISTS prijateljstvo_id integer REFERENCES prijateljstva(id) ON DELETE CASCADE"))
        conn.execute(text("ALTER TABLE obavestenja ADD COLUMN IF NOT EXISTS grupa_id integer REFERENCES grupe(id) ON DELETE CASCADE"))
        conn.execute(text("ALTER TABLE signali ADD COLUMN IF NOT EXISTS grupa_id integer REFERENCES grupe(id) ON DELETE SET NULL"))
    # sesije starije od 30 dana ne važe — počisti ih
    conn.execute(text("DELETE FROM sesije WHERE created_at < :g"), {"g": sad() - SESIJA_TRAJE})

# ---------- prelazak na grupe + članstva (jednom, na postojećoj Postgres bazi) ----------
# Ranije: mentorstva (ucenik_id, mentor_id), radionice (mentor_id) + ucesnici, kursevi (mentor_id) + kurs_upisi.
# Sada: grupe (zajedničko) + clanstva (ko je u grupi i u kojoj ulozi); mentorstva/radionice/kursevi čuvaju samo svoja polja
# i imaju isti id kao njihova grupa. Radionice i kursevi dobijaju nove id-jeve (pomeraj), da se ne poklope sa mentorstvima.
# Sve je u jednoj transakciji: ako bilo šta ne uspe, baza ostaje kakva je bila, a server se ne podiže (Render ostavlja staru verziju).
# Stari podaci ostaju u rezervnim tabelama staro_*.
def u_grupe():
    if engine.dialect.name != "postgresql":
        return
    with engine.begin() as c:
        q = lambda sql, **k: c.execute(text(sql), k)
        if not q("SELECT 1 FROM information_schema.columns WHERE table_name = 'mentorstva' AND column_name = 'mentor_id'").first():
            return   # već prebačeno
        print("Baza: prelazak na grupe + clanstva…")

        def skini_fk(tabela, cilj):
            for (ime,) in q("SELECT conname FROM pg_constraint WHERE contype = 'f' AND conrelid = CAST(:t AS regclass) "
                            "AND confrelid = CAST(:c AS regclass)", t=tabela, c=cilj).all():
                q(f'ALTER TABLE {tabela} DROP CONSTRAINT "{ime}"')

        for t in ("mentorstva", "radionice", "ucesnici", "kursevi", "kurs_upisi", "ocene", "termini", "poruke"):
            q(f"CREATE TABLE IF NOT EXISTS staro_{t} AS TABLE {t}")

        off_r = q("SELECT COALESCE(MAX(id), 0) FROM mentorstva").scalar()
        off_k = off_r + q("SELECT COALESCE(MAX(id), 0) FROM radionice").scalar()

        # veze koje pokazuju na stare id-jeve skidaju se pre pomeranja, pa se vraćaju na grupe/kurseve
        for tabela, cilj in (("ucesnici", "radionice"), ("ocene", "radionice"), ("ocene", "mentorstva"),
                             ("kurs_upisi", "kursevi"), ("kurs_fajlovi", "kursevi"), ("obavestenja", "kursevi"),
                             ("termini", "mentorstva"), ("poruke", "mentorstva")):
            skini_fk(tabela, cilj)
        # u dva koraka (preko negativnih), da se usput ne sudare sa postojećim id-jem
        for t, o in (("radionice", off_r), ("kursevi", off_k)):
            q(f"UPDATE {t} SET id = -id")
            q(f"UPDATE {t} SET id = -id + :o", o=o)
        q("UPDATE kurs_fajlovi SET kurs_id = kurs_id + :o", o=off_k)
        q("UPDATE obavestenja SET kurs_id = kurs_id + :o WHERE kurs_id IS NOT NULL", o=off_k)

        q("""INSERT INTO grupe (id, tip, oblast_id, created_at)
             SELECT id, 'mentorstvo', oblast_id, created_at FROM mentorstva
             UNION ALL SELECT id, 'radionica', oblast_id, created_at FROM radionice
             UNION ALL SELECT id, 'kurs', oblast_id, created_at FROM kursevi""")
        q("SELECT setval(pg_get_serial_sequence('grupe', 'id'), (SELECT COALESCE(MAX(id), 0) + 1 FROM grupe), false)")
        q("""INSERT INTO clanstva (grupa_id, user_id, uloga, created_at)
             SELECT id, mentor_id, 'mentor', created_at FROM mentorstva
             UNION ALL SELECT id, ucenik_id, 'ucenik', created_at FROM mentorstva
             UNION ALL SELECT id, mentor_id, 'mentor', created_at FROM radionice
             UNION ALL SELECT radionica_id + :r, user_id, 'ucenik', created_at FROM ucesnici
             UNION ALL SELECT id, mentor_id, 'mentor', created_at FROM kursevi
             UNION ALL SELECT kurs_id + :k, user_id, 'ucenik', created_at FROM kurs_upisi
             ON CONFLICT DO NOTHING""", r=off_r, k=off_k)

        # ocena pripada grupi (ranije: mentorstvo ILI radionica)
        q("ALTER TABLE ocene ADD COLUMN grupa_id integer")
        q("UPDATE ocene SET grupa_id = COALESCE(mentorstvo_id, radionica_id + :r)", r=off_r)
        q("DELETE FROM ocene WHERE grupa_id IS NULL")
        q("ALTER TABLE ocene ALTER COLUMN grupa_id SET NOT NULL")
        q("ALTER TABLE ocene DROP COLUMN mentorstvo_id CASCADE, DROP COLUMN radionica_id CASCADE")
        q("ALTER TABLE ocene ADD CONSTRAINT ocene_grupa_id_fkey FOREIGN KEY (grupa_id) REFERENCES grupe(id) ON DELETE CASCADE")
        q("ALTER TABLE ocene ADD CONSTRAINT uq_ocena_jednom_po_grupi UNIQUE (ucenik_id, grupa_id)")
        q("CREATE INDEX IF NOT EXISTS ix_ocene_grupa_id ON ocene (grupa_id)")

        # termini i poruke pripadaju grupi (ranije samo mentorstvu)
        for t in ("termini", "poruke"):
            q(f"ALTER TABLE {t} RENAME COLUMN mentorstvo_id TO grupa_id")
            q(f"ALTER TABLE {t} ADD CONSTRAINT {t}_grupa_id_fkey FOREIGN KEY (grupa_id) REFERENCES grupe(id) ON DELETE CASCADE")
            q(f"DROP INDEX IF EXISTS ix_{t}_mentorstvo_id")
            q(f"CREATE INDEX IF NOT EXISTS ix_{t}_grupa_id ON {t} (grupa_id)")

        # mentorstva/radionice/kursevi: zajednička polja i članovi su prešli u grupe i clanstva
        for t in ("mentorstva", "radionice", "kursevi"):
            kolone = ["mentor_id", "oblast_id", "created_at"] + (["ucenik_id"] if t == "mentorstva" else [])
            q(f"ALTER TABLE {t} " + ", ".join(f"DROP COLUMN {k} CASCADE" for k in kolone))
            q(f"ALTER TABLE {t} ALTER COLUMN id DROP DEFAULT")
            q(f"ALTER TABLE {t} ADD CONSTRAINT {t}_id_fkey FOREIGN KEY (id) REFERENCES grupe(id) ON DELETE CASCADE")
            q(f"DROP SEQUENCE IF EXISTS {t}_id_seq")
        q("ALTER TABLE kurs_fajlovi ADD CONSTRAINT kurs_fajlovi_kurs_id_fkey FOREIGN KEY (kurs_id) REFERENCES kursevi(id) ON DELETE CASCADE")
        q("ALTER TABLE obavestenja ADD CONSTRAINT obavestenja_kurs_id_fkey FOREIGN KEY (kurs_id) REFERENCES kursevi(id) ON DELETE CASCADE")
        q("DROP TABLE ucesnici, kurs_upisi")
        print(f"Baza: prebačeno u grupe ({q('SELECT COUNT(*) FROM grupe').scalar()}) i clanstva ({q('SELECT COUNT(*) FROM clanstva').scalar()}).")
u_grupe()

# ---------- ograničenja u bazi ----------
# Nova baza dobija CHECK-ove iz modela (create_all). Postojeća (Postgres na Renderu) ih dobija ovde kao NOT VALID:
# važe za svaki novi i izmenjen red, a stari redovi se ne proveravaju — start servera nikad ne pada zbog starih podataka.
# Indeksi (delimični i po izrazu) prave se ovde za obe baze. Svaki korak je zaseban: ako jedan ne uspe, ostali se primene.
def ogranicenja():
    koraci = []
    if engine.dialect.name == "postgresql":
        for tabela in models.Base.metadata.sorted_tables:
            for c in tabela.constraints:
                if isinstance(c, CheckConstraint) and c.name and str(c.name).startswith("ck_"):
                    koraci.append(f"""DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '{c.name}') THEN
                        ALTER TABLE {tabela.name} ADD CONSTRAINT {c.name} CHECK ({c.sqltext}) NOT VALID; END IF; END $$""")
                    # ako su i stari redovi ispravni, ograničenje postaje potpuno (VALID); ako nisu, ostaje NOT VALID
                    koraci.append(f"ALTER TABLE {tabela.name} VALIDATE CONSTRAINT {c.name}")
    najmanji, najveci = ("LEAST", "GREATEST") if engine.dialect.name == "postgresql" else ("MIN", "MAX")
    koraci += [
        # tačno jedan mentor po grupi (da mentor postoji, proverava API pri pravljenju grupe)
        "CREATE UNIQUE INDEX IF NOT EXISTS ux_clanstvo_jedan_mentor ON clanstva (grupa_id) WHERE uloga = 'mentor'",
        # jedno prijateljstvo po paru, bez obzira ko je poslao zahtev
        f"CREATE UNIQUE INDEX IF NOT EXISTS ux_prijateljstvo_par ON prijateljstva ({najmanji}(od_id, za_id), {najveci}(od_id, za_id))",
        # brzina: tabla mentora čita samo otvorene signale po oblasti; grupe se traže po članu i ulozi
        "CREATE INDEX IF NOT EXISTS ix_signali_otvoreni ON signali (oblast_id, created_at) WHERE status = 'otvoren'",
        "CREATE INDEX IF NOT EXISTS ix_clanstva_uloga ON clanstva (user_id, uloga)",
        "CREATE INDEX IF NOT EXISTS ix_vestine_oblast ON vestine (oblast_id, uloga)",
    ]
    for sql in koraci:
        try:
            with engine.begin() as c:
                c.execute(text(sql))
        except Exception as e:   # npr. stari duplikati sprečavaju jedinstveni indeks — server ipak radi
            print("UPOZORENJE: ograničenje nije primenjeno:", str(e).splitlines()[0][:200])
ogranicenja()

# Primeri u Arhivi signala (bez šifri, označeni kao primer), da pretraga i prepoznavanje sličnog signala rade od prvog dana.
PRIMERI_ARHIVE = [
    ("it", "Python",
     "Ne razumem kako da pročitam podatke iz CSV fajla u Pythonu i izračunam prosek jedne kolone. Dobijam grešku da ne mogu da saberem string i broj.",
     "csv modul sve vrednosti čita kao tekst. Koraci: 1) otvori fajl sa with open(..., encoding=\"utf-8\") i koristi csv.DictReader; "
     "2) svaku vrednost pretvori u broj sa float(red[\"ocena\"]) pre sabiranja; 3) preskoči prazne redove proverom if red[\"ocena\"]; "
     "4) prosek = zbir / broj redova. Za veće tabele isto radi pandas.read_csv i df[\"ocena\"].mean()."),
    ("it", "React / Web Dev",
     "U Reactu mi se komponenta beskonačno ponovo crta kad u useEffect pozovem fetch i postavim state.",
     "Uzrok je useEffect bez niza zavisnosti: posle svakog setState efekat se ponovo pokreće. Dodaj prazan niz [] kao drugi argument "
     "da se fetch pozove samo jednom pri učitavanju, ili navedi tačno vrednosti od kojih zavisi (npr. [id]). "
     "Uz to AbortController, da se zahtev otkaže kad se komponenta ukloni."),
    ("it", "Python",
     "Želim da naučim backend u Pythonu, ali ne znam odakle da počnem ni šta je zapravo API.",
     "Put koji smo prošli: 1) osnove Pythona (funkcije, liste, rečnici) dok ne pišeš male skripte bez gledanja; "
     "2) kako radi HTTP: zahtev, odgovor, GET i POST, JSON; 3) prvi API u FastAPI-ju ili Flasku: jedna ruta koja vraća listu, pa ruta koja prima podatke; "
     "4) baza: SQLite pa PostgreSQL, preko SQLAlchemy-ja; 5) mini projekat, npr. API za listu zadataka, i objava na Render. "
     "API je samo dogovor kako drugi program traži podatke od tvog servera."),
    ("dizajn", "UI/UX u Figmi",
     "Ne znam kako da napravim dugme u Figmi koje se samo širi kad promenim tekst, svaki put ručno povlačim ivice.",
     "Koristi Auto layout: izaberi tekst i pozadinu pa Shift+A. Postavi horizontalni i vertikalni razmak (npr. 16 i 10) i širinu na Hug contents. "
     "Od toga napravi komponentu (Ctrl+Alt+K) i dodaj varijante za stanja: osnovno, hover, onemogućeno. Tekst menjaš u instanci, a dugme se samo prilagođava."),
    ("nauka", "Priprema za prijemni iz matematike",
     "Na prijemnom iz matematike se stalno zbunim kod kvadratnih nejednačina, ne znam kada je rešenje između nula a kada van njih.",
     "Umesto pamćenja pravila skiciraj parabolu: 1) nađi nule kvadratne funkcije; 2) pogledaj znak koeficijenta a, za a > 0 parabola je okrenuta nagore; "
     "3) za a > 0 izraz je negativan između nula, a pozitivan van njih (za a < 0 obrnuto); 4) proveri jednim brojem iz intervala. "
     "Posle toga 10 zadataka sa prošlih prijemnih, rešenih istim koracima."),
    ("umetnost", "Gitara",
     "Ne mogu čisto da odsviram barre akord F na gitari, žice zuje i bole me prsti.",
     "Ne pritiska se jačinom nego položajem: kažiprst blago okreni na koščatu ivicu i postavi ga tik uz pragić, palac iza vrata u visini srednjeg prsta, "
     "lakat opušten uz telo. Vežba: 2 minuta dnevno samo barre na 1. pragu, pa žicu po žicu proveri da li zvoni. "
     "Dok ne proradi, sviraj malo F (Fmaj7) bez pune barre hvatke."),
]

def seed():
    with SessionLocal() as db:
        postoje = {o.slug for o in db.query(models.Oblast)}
        for slug, naziv, opis, ikonica in OBLASTI:
            if slug not in postoje:
                db.add(models.Oblast(slug=slug, naziv=naziv, opis=opis, ikonica=ikonica))
        db.flush()
        # shortcut: primer koji fali se dopisuje pri svakom pokretanju, pa se primer koji moderator obriše vrati posle restarta
        oblasti = {o.slug: o.id for o in db.query(models.Oblast)}
        postoje = {a.problem for a in db.query(models.ArhivaSignala.problem)}
        for slug, teme, problem, resenje in PRIMERI_ARHIVE:
            if problem not in postoje:
                db.add(models.ArhivaSignala(oblast_id=oblasti[slug], teme=teme, problem=problem, resenje=resenje))
        db.commit()

seed()

# /docs i /openapi.json samo lokalno (DEV=1), ne na sajtu
app = FastAPI(title="Mentorstvo 2.0",
              **({} if os.getenv("DEV") == "1" else {"docs_url": None, "redoc_url": None, "openapi_url": None}))

# CORS: API sme da zove samo naš sajt (+ localhost za razvoj). Lista domena iz .env.
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]

# Vrednost koju baza ne prima (npr. ID veći od najvećeg celog broja) je greška u zahtevu, ne na serveru.
@app.exception_handler(IntegrityError)
async def integrity_error(request, exc):
    # baza je odbila red koji krši pravilo (npr. dva ista zahteva u istom trenutku) — 409 umesto 500
    return JSONResponse(status_code=409, content={"detail": "Ovo već postoji ili nije dozvoljeno"})

@app.exception_handler(DataError)
def neispravan_podatak(request: Request, e: DataError):
    return JSONResponse({"detail": "Neispravan podatak u zahtevu"}, status_code=400)

class RedZahteva:
    """Najviše 30 zahteva u obradi, ostali čekaju. Bez ovoga se pod opterećenjem zaglavi: svaki zahtev
    uzme konekciju iz bazena (current_user), pa čeka slobodnu nit za rutu, a niti čekaju konekcije."""
    def __init__(self, app):
        self.app, self.mesta = app, asyncio.Semaphore(30)   # manje od bazena (50) i od niti (40)
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        async with self.mesta:
            await self.app(scope, receive, send)

app.add_middleware(RedZahteva)
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                   allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$" if os.getenv("DEV") == "1" else None,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
                   allow_headers=["Authorization", "Content-Type"])

# ---------- lozinke i tokeni ----------
ITERACIJE = 600_000   # OWASP preporuka za PBKDF2-HMAC-SHA256

def hash_password(p: str) -> str:
    salt = os.urandom(16)
    h = hashlib.pbkdf2_hmac("sha256", p.encode(), salt, ITERACIJE)
    return f"pbkdf2_sha256${ITERACIJE}${salt.hex()}${h.hex()}"

def check_password(p: str, stored: str) -> bool:
    _, n, salt, h = stored.split("$")
    novo = hashlib.pbkdf2_hmac("sha256", p.encode(), bytes.fromhex(salt), int(n))
    return hmac.compare_digest(novo.hex(), h)

# Kad nalog ne postoji, lozinka se ipak proverava (protiv ovog heša), da vreme odgovora ne oda ko ima nalog.
LAZNI_HES = hash_password(secrets.token_hex(16))

def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()

def new_session(db: Session, user: models.User) -> schemas.TokenOut:
    token = secrets.token_urlsafe(32)
    db.add(models.Sesija(token_hash=token_hash(token), user_id=user.id))
    db.commit()
    return schemas.TokenOut(token=token, korisnik=ja_out(db, user))

bearer = HTTPBearer(auto_error=False)

def najdi_sesiju(cred, db) -> models.Sesija | None:
    if cred is None:
        return None
    sesija = db.get(models.Sesija, token_hash(cred.credentials))
    if sesija is not None and sesija.created_at < sad() - SESIJA_TRAJE:
        db.delete(sesija); db.commit(); sesija = None
    return sesija

# ---------- uloge i zabrana ----------
TRAJNO = datetime(9999, 1, 1)

def uloga_od(user: models.User) -> str:
    """Admini su email-ovi iz ADMIN_EMAILS; moderatore postavlja admin u panelu."""
    return "admin" if user.email in ADMINI else user.uloga

def je_mod(user: models.User) -> bool:
    return uloga_od(user) in ("moderator", "admin")

def je_banovan(user: models.User) -> bool:
    return user.banovan_do is not None and user.banovan_do > sad()

nije_banovan = lambda: or_(models.User.banovan_do.is_(None), models.User.banovan_do <= sad())

def ban_poruka(user: models.User) -> str:
    do = "trajno" if user.banovan_do >= TRAJNO else "do " + user.banovan_do.strftime("%d.%m.%Y.")
    return f"Nalog je blokiran {do}. Razlog: {user.ban_razlog or 'kršenje pravila'}."

def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer),
                 db: Session = Depends(get_db)) -> models.User:
    """Zavisnost za sve rute koje traže prijavu: korisnik se uzima iz tokena, ne iz tela zahteva."""
    if cred is None:
        raise HTTPException(401, "Potrebna je prijava")
    sesija = najdi_sesiju(cred, db)
    if sesija is None:
        raise HTTPException(401, "Sesija je istekla, prijavi se ponovo")
    if je_banovan(sesija.user):
        raise HTTPException(401, ban_poruka(sesija.user))
    return sesija.user

def optional_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer),
                  db: Session = Depends(get_db)) -> models.User | None:
    """Za javne rute koje prijavljenom korisniku prikazuju nešto više (skor, link radionice)."""
    sesija = najdi_sesiju(cred, db)
    return sesija.user if sesija and not je_banovan(sesija.user) else None

# ---------- pomoćne ----------
def obrisi_grupe(db: Session, user: models.User):
    """Pre brisanja naloga: grupe koje vodi i mentorstva u kojima uči nestaju s njim (samo članstvo bi
    nestalo, a grupa bez mentora ili mentorstvo bez učenika nema smisla)."""
    M = models.Mentorstvo
    for g in db.query(models.Grupa).filter(models.Grupa.mentor_id == user.id).all() + db.query(M).filter(M.ucenik_id == user.id).all():
        db.delete(g)
    db.flush()

def get_or_404(db, model, id):
    obj = db.get(model, id)
    if not obj:
        raise HTTPException(404, f"{model.__name__} ne postoji")
    return obj

def oblast_po_slugu(db: Session, slug: str) -> models.Oblast:
    o = db.query(models.Oblast).filter_by(slug=slug).first()
    if not o:
        raise HTTPException(404, f"Nepoznata oblast: {slug}")
    return o

def predaje(user: models.User, oblast_id: int) -> models.Vestina | None:
    return next((v for v in user.vestine if v.uloga == "predaje" and v.oblast_id == oblast_id), None)

def ocene_po_uceniku(db: Session, mentor_id: int) -> list[models.Ocena]:
    """Svaki učenik se broji jednom (poslednja ocena), da se ocene ne nabijaju sa više mentorstava."""
    O = models.Ocena
    poslednje = {}
    for o in db.query(O).filter(O.mentor_id == mentor_id).order_by(O.id):
        poslednje[o.ucenik_id] = o
    return list(poslednje.values())

def dokazan_ocenama(db: Session, mentor_id: int) -> bool:
    zv = [o.zvezdice for o in ocene_po_uceniku(db, mentor_id)]
    return len(zv) >= DOKAZAN_OCENAMA[0] and sum(zv) / len(zv) >= DOKAZAN_OCENAMA[1]

def nov_mentor(db: Session, user: models.User) -> bool:
    """Bez odobrenog dokaza ni u jednoj oblasti i bez dobrih ocena: važi ograničenje broja učenika."""
    return not any(v.uloga == "predaje" and v.verifikacija == "potvrdjena" for v in user.vestine) \
        and not dokazan_ocenama(db, user.id)

def proveri_limit(db: Session, mentor: models.User, osim: int | None = None):
    """Broje se mentorstva koja je mentor prihvatio i koja traju (zahtev koji još nije prihvatio se ne broji)."""
    M = models.Mentorstvo
    if nov_mentor(db, mentor) and db.query(M).filter(M.mentor_id == mentor.id, M.id != (osim or 0), M.status.in_(["ceka", "aktivno"]),
                                                    M.mentor_prihvatio_at.isnot(None)).count() >= NOV_MENTOR_LIMIT:
        raise HTTPException(409, f"Nov mentor može da ima najviše {NOV_MENTOR_LIMIT} učenika istovremeno. "
                                 "Završi jedno mentorstvo, skupi 3 ocene ili dodaj dokaz znanja.")

def moze_da_vodi(user: models.User, oblast_id: int, sta: str):
    """Radionicu i kurs vodi mentor sa odobrenim dokazom u toj oblasti ili onaj koga su učenici dobro ocenili.
    Vođenje je radnja mentora, pa nalog prelazi u režim Mentor."""
    v = predaje(user, oblast_id)
    if v is None or (v.verifikacija != "potvrdjena" and not dokazan_ocenama(object_session(user), user.id)):
        raise HTTPException(403, f"{sta} vodi mentor sa odobrenim dokazom (GitHub, portfolio, sertifikat) ili sa 3 dobre ocene učenika")
    user.mod = "mentor"

def u_utc(d: datetime) -> datetime:
    """Vreme iz zahteva → UTC bez oznake zone, kako se čuva u bazi."""
    return d.astimezone(timezone.utc).replace(tzinfo=None) if d.tzinfo else d

def nova_sifra(db: Session) -> str:
    # bez slova koja se lako mešaju (0/O, 1/I)
    while True:
        kod = "M-" + "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(4))
        if not db.query(models.User).filter_by(anon_code=kod).first():
            return kod

# ---------- Blind Matching ----------
# Jednostavna heuristika (skor 0–1) umesto AI-ja; potpis ostaje isti kad se zameni modelom.
NIVO = {"pocetni": 0, "srednji": 1, "napredni": 2}

def skor(ucenik: models.User, mentor: models.User, oblast_id: int) -> float:
    m = predaje(mentor, oblast_id)
    if m is None:
        return 0.0
    u = next((v for v in ucenik.vestine if v.uloga == "uci" and v.oblast_id == oblast_id), None)
    s = 0.4
    if u is None:
        s += 0.1
    else:
        razlika = NIVO[m.nivo] - NIVO[u.nivo]
        s += 0.25 if razlika >= 1 else 0.1 if razlika == 0 else 0
    if ucenik.profil and mentor.profil:
        zajednicki = set(ucenik.profil.stil.split(",")) & set(mentor.profil.stil.split(","))
        s += min(0.1 * len(zajednicki), 0.3)
    if u is not None:
        s += min(0.1 * len(iste_teme(u.teme, m.teme)), 0.2)
    s += 0.05 if m.verifikacija == "potvrdjena" else 0
    return round(min(s, 1.0), 2)

def iste_teme(a: str | None, b: str | None) -> set[str]:
    """Uže teme iz ankete ("Python, Web") koje imaju i učenik i mentor, bez obzira na mala/velika slova."""
    return {t.strip().lower() for t in (a or "").split(",") if t.strip()} & {t.strip().lower() for t in (b or "").split(",") if t.strip()}

# ---------- poeni i ocene ----------
def odrzani_casovi(db: Session, *uslov) -> list[tuple[models.Mentorstvo, models.Termin | None]]:
    """Održani časovi 1 na 1: svaki održan termin, a završeno mentorstvo bez termina (pre kalendara) kao jedan čas."""
    M, T = models.Mentorstvo, models.Termin
    casovi = [(t_m, t) for t, t_m in db.query(T, M).join(M, T.grupa_id == M.id).filter(T.status == "odrzan", *uslov)]
    sa_terminom = {m.id for m, _ in casovi}
    casovi += [(m, None) for m in db.query(M).filter(M.status == "zavrseno", *uslov) if m.id not in sa_terminom]
    return casovi

def statistika(db: Session, user: models.User, istorija: bool = False) -> schemas.Statistika:
    ist = []
    for v in user.vestine:
        if v.uloga == "predaje" and v.verifikacija == "potvrdjena":
            ist.append(schemas.PoenStavka(tekst=f"Odobren dokaz — {v.oblast.naziv}",
                                          poeni=POENI["provera"] if v.poeni_dokaz is None else v.poeni_dokaz))
    M = models.Mentorstvo
    for m, t in odrzani_casovi(db, M.mentor_id == user.id):
        if t:   # poeni samo za čas koji je potvrdio učenik (stara završena mentorstva bez termina se ne boduju)
            ist.append(schemas.PoenStavka(tekst=f"Održan čas — {m.oblast.naziv} ({m.ucenik.anon_code}, {t.vreme:%d.%m.})", poeni=POENI["cas"]))
    ocene = ocene_po_uceniku(db, user.id)
    for o in ocene:
        if POENI_OCENA[o.zvezdice]:
            ist.append(schemas.PoenStavka(tekst=f"Ocena {o.zvezdice} ★ od {db.get(models.User, o.ucenik_id).anon_code}",
                                          poeni=POENI_OCENA[o.zvezdice]))
    for m in db.query(M).filter(M.mentor_id == user.id, M.signal_id.isnot(None), M.pokrenuo == "mentor"):
        s = db.get(models.Signal, m.signal_id)
        if s and m.mentor_prihvatio_at and m.mentor_prihvatio_at - s.created_at <= timedelta(hours=24):
            ist.append(schemas.PoenStavka(tekst=f"Brz odgovor na signal — {s.naslov}", poeni=POENI["brz_odgovor"]))
    R = models.Radionica
    for r in db.query(R).filter(R.mentor_id == user.id, R.status == "odrzana"):
        ocenili = db.query(models.Ocena).filter_by(grupa_id=r.id).count()
        if ocenili:
            ist.append(schemas.PoenStavka(tekst=f"Održana radionica — {r.naslov} ({ocenili} učenika ocenilo)",
                                          poeni=POENI["ucenik_na_radionici"] * ocenili))
    poeni = sum(x.poeni for x in ist)
    zv = [o.zvezdice for o in ocene]
    dobar = len(zv) >= DOKAZAN_OCENAMA[0] and sum(zv) / len(zv) >= DOKAZAN_OCENAMA[1]
    return schemas.Statistika(poeni=poeni, nivo=next(n for p, n in NIVOI if poeni >= p),
                              prosek=round(sum(zv) / len(zv), 2) if len(zv) >= MIN_OCENA else None,
                              broj_ocena=len(zv), istorija=ist if istorija else [], dokazan_ocenama=dobar,
                              nov=not dobar and not any(v.uloga == "predaje" and v.verifikacija == "potvrdjena" for v in user.vestine),
                              limit=NOV_MENTOR_LIMIT)

def ja_out(db: Session, user: models.User) -> schemas.Ja:
    ja = schemas.Ja.model_validate(user)
    ja.uloga = uloga_od(user)
    ja.statistika = statistika(db, user, istorija=True)
    return ja

@app.get("/poeni")
def pravila_poena():
    """Pravila za poene i nivoe, da ih frontend prikaže iz jednog izvora."""
    return {"poeni": POENI, "poeni_ocena": POENI_OCENA, "limit": NOV_MENTOR_LIMIT, "nivoi": [{"min": p, "naziv": n} for p, n in NIVOI], "min_ocena": MIN_OCENA}

# ---------- potvrda emaila (kod šalje i proverava server, preko EmailJS-a) ----------
KOD_VAZI_MIN = 10          # kod važi 10 minuta
KOD_MAX_POKUSAJA = 5       # posle 5 pogrešnih unosa kod se poništava
KOD_PAUZA_S = 60           # novi kod najranije posle 60 s
MEJL_DNEVNO = int(os.getenv("MAX_MEJLOVA_DNEVNO") or 150)   # čuva EmailJS kvotu
MEJL_PO_ADRESI = 5         # kodova na istu adresu za sat (brani tuđe sanduče od zatrpavanja)
# shortcut: brojači mejlova su u memoriji (restart ih briše); sa više servera prebaciti u bazu.
poslati_mejlovi: list[tuple[datetime, str]] = []

def kod_hash(user_id: int, kod: str) -> str:
    return hashlib.sha256(f"{user_id}:{kod}".encode()).hexdigest()

def posalji_novi_kod(db: Session, user: models.User, posle_lozinke: bool, svrha: str = "potvrda") -> schemas.KodPoslat:
    """Brojač pogrešnih unosa vraća se na 0 samo posle tačne lozinke, ne na „pošalji ponovo“."""
    K = models.Kod
    rec = db.get(K, user.id)
    if rec and u_utc(rec.created_at) > sad() - timedelta(seconds=KOD_PAUZA_S):
        raise HTTPException(429, "Kod je upravo poslat. Novi možeš da tražiš za minut.")
    poslati_mejlovi[:] = [(t, e) for t, e in poslati_mejlovi if t > sad() - timedelta(days=1)]
    if len(poslati_mejlovi) >= MEJL_DNEVNO:
        raise HTTPException(429, "Server je danas poslao previše emailova. Pokušaj ponovo sutra.")
    if sum(1 for t, e in poslati_mejlovi if e == user.email and t > sad() - timedelta(hours=1)) >= MEJL_PO_ADRESI:
        raise HTTPException(429, "Na ovu adresu je poslato previše kodova. Pokušaj ponovo za sat.")
    kod = f"{secrets.randbelow(1_000_000):06d}"
    if rec is None:
        rec = K(user_id=user.id, pokusaji=0)
    elif posle_lozinke:
        rec.pokusaji = 0
    rec.kod_hash = kod_hash(user.id, kod)
    rec.created_at, rec.istice = sad(), sad() + timedelta(minutes=KOD_VAZI_MIN)
    db.add(rec)
    db.flush()
    posta.posalji_kod(user.email, user.ime, kod, svrha)   # ako slanje padne, ništa se ne čuva
    poslati_mejlovi.append((sad(), user.email))
    db.commit()
    return schemas.KodPoslat(email=user.email)

# shortcut: pogrešne prijave se broje u memoriji (restart ih briše); sa više servera prebaciti u bazu.
pogresne_prijave: dict[str, list[datetime]] = {}
MAX_POGRESNIH = 10   # po emailu u 15 minuta, pa pauza (pogađanje lozinke)
MAX_POGRESNIH_IP = 50   # po adresi u 15 minuta (isprobavanje mnogo naloga); veće jer je cela škola često na jednoj adresi
# shortcut: adresa je prva iz X-Forwarded-For (Render proxy) i može se lažirati; za ozbiljnu zaštitu limit na nivou proxyja.
def ip_adresa(request: Request) -> str:
    return request.headers.get("x-forwarded-for", request.client.host if request.client else "").split(",")[0].strip()

def po_emailu(db: Session, email: str) -> models.User | None:
    return db.query(models.User).filter_by(email=email.strip().lower()).first()

# ---------- nalog ----------
@app.post("/auth/registracija", response_model=schemas.KodPoslat)
def register(data: schemas.UserCreate, db: Session = Depends(get_db)):
    """Pravi nepotvrđen nalog i šalje kod na email. Token se dobija na /auth/potvrdi."""
    stari = po_emailu(db, data.email)
    if stari and stari.verifikovan:
        raise HTTPException(409, "Nalog sa ovim emailom već postoji")
    if stari:   # nepotvrđen nalog ne zauzima email (neko je možda upisao tuđi)
        db.query(models.Kod).filter_by(user_id=stari.id).delete()
        db.delete(stari)
        db.flush()
    user = models.User(**data.model_dump(exclude={"password"}), verifikovan=False,
                       password_hash=hash_password(data.password), anon_code=nova_sifra(db))
    db.add(user)
    db.flush()
    return posalji_novi_kod(db, user, posle_lozinke=True)

@app.post("/auth/prijava", response_model=schemas.TokenOut | schemas.KodPoslat)
def login(data: schemas.Login, request: Request, db: Session = Depends(get_db)):
    """Potvrđen nalog dobija token odmah; nepotvrđen dobija novi kod na email."""
    kljuc, ip = data.email.strip().lower(), "ip:" + ip_adresa(request)
    skoro = lambda k: [t for t in pogresne_prijave.get(k, []) if t > sad() - timedelta(minutes=15)]
    pokusaji, sa_adrese = skoro(kljuc), skoro(ip)
    if len(pokusaji) >= MAX_POGRESNIH or len(sa_adrese) >= MAX_POGRESNIH_IP:
        raise HTTPException(429, "Previše pogrešnih pokušaja. Probaj ponovo za 15 minuta ili zatraži novu lozinku.")
    user = po_emailu(db, data.email)
    ok = check_password(data.password, user.password_hash if user else LAZNI_HES)
    if not user or not ok:
        pogresne_prijave[kljuc] = pokusaji + [sad()]
        pogresne_prijave[ip] = sa_adrese + [sad()]   # uspešna prijava ga ne briše, da se ne resetuje svojim nalogom
        raise HTTPException(401, "Pogrešan email ili lozinka")
    pogresne_prijave.pop(kljuc, None)
    if je_banovan(user):
        raise HTTPException(403, ban_poruka(user))
    if not user.verifikovan:
        return posalji_novi_kod(db, user, posle_lozinke=True)
    return new_session(db, user)

def iskoristi_kod(db: Session, email: str, kod: str, ponovo: str) -> models.User:
    """Proverava kod iz emaila i briše ga (jednokratan). ponovo = kako se dobija novi kod, za poruku o grešci."""
    user = po_emailu(db, email)
    K = models.Kod
    rec = user and db.get(K, user.id)
    if not rec or u_utc(rec.istice) <= sad():
        raise HTTPException(400, f"Kod je istekao ili ne postoji. {ponovo}")
    if not hmac.compare_digest(rec.kod_hash, kod_hash(user.id, kod.strip())):
        rec.pokusaji += 1
        ostalo = KOD_MAX_POKUSAJA - rec.pokusaji
        if ostalo <= 0:
            db.delete(rec)
        db.commit()
        raise HTTPException(400, f"Pogrešan kod. Preostalo pokušaja: {ostalo}" if ostalo > 0
                                 else f"Previše pogrešnih pokušaja. {ponovo}")
    db.delete(rec)
    return user

@app.post("/auth/potvrdi", response_model=schemas.TokenOut)
def confirm(data: schemas.Potvrda, db: Session = Depends(get_db)):
    user = iskoristi_kod(db, data.email, data.kod, "Prijavi se ponovo da dobiješ novi kod.")
    user.verifikovan = True
    db.commit()
    return new_session(db, user)

@app.post("/auth/zaboravljena-lozinka", response_model=schemas.KodPoslat)
def forgot_password(data: schemas.EmailIn, db: Session = Depends(get_db)):
    """Kod za novu lozinku na email. Odgovor je isti i kad nalog ne postoji, da se ne otkrije ko ima nalog."""
    user = po_emailu(db, data.email)
    if user and not je_banovan(user):
        posalji_novi_kod(db, user, posle_lozinke=True, svrha="lozinka")
    return schemas.KodPoslat(email=data.email.strip().lower())

@app.post("/auth/nova-lozinka", response_model=schemas.TokenOut)
def reset_password(data: schemas.NovaLozinka, db: Session = Depends(get_db)):
    """Kod iz emaila + nova lozinka: stare sesije se gase (i na drugim uređajima), dobija se nova prijava."""
    user = iskoristi_kod(db, data.email, data.kod, "Zatraži novi kod.")
    if je_banovan(user):
        raise HTTPException(403, ban_poruka(user))
    user.password_hash = hash_password(data.password)
    user.verifikovan = True   # kod je stigao na taj email, pa je i email potvrđen
    db.query(models.Sesija).filter_by(user_id=user.id).delete()
    db.commit()
    return new_session(db, user)

@app.post("/auth/kod-ponovo", response_model=schemas.KodPoslat)
def resend_code(data: schemas.EmailIn, db: Session = Depends(get_db)):
    """Novi kod samo dok prethodni još važi (lozinka je bila tačna pre najviše 10 minuta)."""
    user = po_emailu(db, data.email)
    rec = user and db.get(models.Kod, user.id)
    if not rec or u_utc(rec.istice) <= sad():
        raise HTTPException(400, "Kod je istekao. Prijavi se ponovo da dobiješ novi kod.")
    return posalji_novi_kod(db, user, posle_lozinke=False)

@app.post("/auth/odjava")
def logout(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)):
    if cred:
        db.query(models.Sesija).filter_by(token_hash=token_hash(cred.credentials)).delete()
        db.commit()
    return {"ok": True}

@app.get("/auth/ja", response_model=schemas.Ja)
def me(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    return ja_out(db, user)

@app.patch("/auth/ja", response_model=schemas.Ja)
def update_me(data: schemas.JaUpdate, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(user, k, v)
    db.commit()
    return ja_out(db, user)

@app.put("/auth/ja/mod", response_model=schemas.Ja)
def set_mode(data: schemas.ModIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    user.mod = data.mod
    db.commit()
    return ja_out(db, user)

@app.delete("/auth/ja")
def delete_me(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    obrisi_grupe(db, user)
    db.delete(user)
    db.commit()
    return {"ok": True}

# ---------- oblasti ----------
@app.get("/oblasti", response_model=list[schemas.OblastOut])
def list_oblasti(db: Session = Depends(get_db)):
    return db.query(models.Oblast).order_by(models.Oblast.id).all()

# ---------- anketa (Skill & Vibe profil) ----------
def sazetak(data: schemas.AnketaIn) -> str:
    # TODO: AI sažetak; za sada šablon
    zna = [v.oblast for v in data.vestine if v.uloga == "zna"]
    predaje_ = [v.oblast for v in data.vestine if v.uloga == "predaje"]
    delovi = ([f"Zna: {', '.join(zna)}"] if zna else []) + ([f"Predaje: {', '.join(predaje_)}"] if predaje_ else [])
    p = data.profil
    delovi.append(f"Stil: {', '.join(p.stilovi)}, tempo: {p.tempo}, energija: {p.energija}")
    return ". ".join(delovi) + "."

@app.put("/anketa", response_model=schemas.Ja)
def save_anketa(data: schemas.AnketaIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Anketa zamenjuje veštine i profil. Verifikacija postojećih veština se čuva."""
    stara = {(v.oblast_id, v.uloga): (v.verifikacija, v.dokaz, v.dokaz_vrsta, v.poeni_dokaz) for v in user.vestine}
    user.vestine.clear()
    db.flush()
    for v in data.vestine:
        o = oblast_po_slugu(db, v.oblast)
        verifikacija, dokaz, vrsta, poeni = stara.get((o.id, v.uloga), ("nema", None, None, None))
        user.vestine.append(models.Vestina(oblast_id=o.id, uloga=v.uloga, nivo=v.nivo, teme=v.teme,
                                           verifikacija=verifikacija, dokaz=dokaz,
                                           dokaz_vrsta=vrsta, poeni_dokaz=poeni))
    profil = data.profil.model_dump()
    profil["stil"] = ",".join(profil.pop("stilovi"))
    if user.profil is None:
        user.profil = models.VibeProfil(stil=profil["stil"])
    for k, v in profil.items():
        setattr(user.profil, k, v)
    user.profil.sazetak = sazetak(data)
    db.commit()
    db.refresh(user)
    return ja_out(db, user)

@app.post("/anketa/verifikacija", response_model=schemas.Ja)
def request_verification(data: schemas.VerifikacijaIn, user: models.User = Depends(current_user),
                         db: Session = Depends(get_db)):
    v = predaje_ili_nova(db, user, oblast_po_slugu(db, data.oblast))
    if v.verifikacija == "potvrdjena":
        raise HTTPException(409, "Ova oblast je već potvrđena")
    v.verifikacija, v.dokaz, v.dokaz_vrsta = "ceka", data.dokaz, data.vrsta
    db.commit()
    return ja_out(db, user)

def predaje_ili_nova(db: Session, user: models.User, o: models.Oblast) -> models.Vestina:
    """Mentor koji potvrđuje oblast time je i predaje; veština se pravi ako je nema."""
    v = predaje(user, o.id)
    if v is None:
        v = models.Vestina(oblast_id=o.id, uloga="predaje", nivo="srednji")
        user.vestine.append(v)
        db.flush()
        db.refresh(v)
    return v

# ---------- admin panel ----------
def moderator(user: models.User = Depends(current_user)) -> models.User:
    if not je_mod(user):
        raise HTTPException(403, "Samo za moderatore i admine")
    return user

def admin(user: models.User = Depends(current_user)) -> models.User:
    if uloga_od(user) != "admin":
        raise HTTPException(403, "Samo za admine")
    return user

def zapisi(db: Session, mod: models.User, akcija: str, cilj: models.User | None, opis: str = ""):
    db.add(models.ModAkcija(moderator=f"{mod.ime} ({mod.anon_code})", akcija=akcija,
                            korisnik=f"{cilj.ime} ({cilj.anon_code})" if cilj else None, opis=opis[:600]))

@app.get("/admin/verifikacije", response_model=list[schemas.VerifikacijaAdminOut])
def pending_verifications(_: models.User = Depends(moderator), db: Session = Depends(get_db)):
    V = models.Vestina
    q = db.query(V).filter(V.verifikacija == "ceka").order_by(V.id)
    return [schemas.VerifikacijaAdminOut(id=v.id, oblast=v.oblast, dokaz=v.dokaz or "", vrsta=v.dokaz_vrsta or "link",
                                         anon_code=db.get(models.User, v.user_id).anon_code,
                                         ime=db.get(models.User, v.user_id).ime) for v in q]

@app.post("/admin/verifikacije/{id}")
def decide_verification(id: int, data: schemas.OdlukaIn, mod: models.User = Depends(moderator),
                        db: Session = Depends(get_db)):
    v = get_or_404(db, models.Vestina, id)
    if v.verifikacija != "ceka":
        raise HTTPException(409, "Ova provera je već rešena")
    v.verifikacija = "potvrdjena" if data.potvrdi else "odbijena"
    if data.potvrdi:
        v.poeni_dokaz = data.poeni
    zapisi(db, mod, "sertifikat", db.get(models.User, v.user_id),
           f"{'Odobren' if data.potvrdi else 'Odbijen'} dokaz ({v.dokaz_vrsta or 'link'}): {v.oblast.naziv}"
           + (f", {data.poeni} poena" if data.potvrdi else ""))
    db.commit()
    return {"ok": True, "verifikacija": v.verifikacija}

def korisnik_admin(db: Session, u: models.User) -> schemas.KorisnikAdmin:
    return schemas.KorisnikAdmin(
        id=u.id, ime=u.ime, email=u.email, anon_code=u.anon_code, uloga=uloga_od(u), godine=u.godine,
        verifikovan=u.verifikovan, created_at=u.created_at, banovan=je_banovan(u), banovan_do=u.banovan_do,
        ban_razlog=u.ban_razlog, poeni=statistika(db, u).poeni,
        broj_prijava=db.query(models.Prijava).filter_by(korisnik_id=u.id).count())

@app.post("/prijave")
def report_user(data: schemas.PrijavaIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Svako može da prijavi drugog korisnika (po šifri) moderatorima."""
    cilj = db.query(models.User).filter_by(anon_code=data.anon_code.strip()).first()
    if not cilj:
        raise HTTPException(404, "Korisnik ne postoji")
    if cilj.id == user.id:
        raise HTTPException(400, "Ne možeš da prijaviš sebe")
    P = models.Prijava
    if db.query(P).filter_by(prijavio_id=user.id, korisnik_id=cilj.id, status="otvorena").first():
        raise HTTPException(409, "Već si prijavio ovog korisnika. Moderatori će pogledati.")
    if db.query(P).filter(P.prijavio_id == user.id, P.created_at > sad() - timedelta(days=1)).count() >= 10:
        raise HTTPException(429, "Poslao si previše prijava danas.")
    db.add(P(prijavio_id=user.id, korisnik_id=cilj.id, gde=data.gde.strip(), razlog=data.razlog.strip()))
    db.commit()
    return {"ok": True}

@app.get("/admin/statistika", response_model=schemas.AdminStatistika)
def admin_stats(_: models.User = Depends(moderator), db: Session = Depends(get_db)):
    U, V = models.User, models.Vestina
    return schemas.AdminStatistika(
        korisnika=db.query(U).filter(U.verifikovan.is_(True)).count(),
        mentora=db.query(V.user_id).filter(V.uloga == "predaje").distinct().count(),
        banovanih=db.query(U).filter(U.banovan_do > sad()).count(),
        otvorenih_prijava=db.query(models.Prijava).filter_by(status="otvorena").count(),
        sertifikata_na_proveri=db.query(V).filter(V.verifikacija == "ceka").count(),
        otvorenih_signala=db.query(models.Signal).filter_by(status="otvoren").count(),
        aktivnih_mentorstava=db.query(models.Mentorstvo).filter_by(status="aktivno").count(),
        radionica=db.query(models.Radionica).filter(models.Radionica.status != "otkazana").count(),
        ocena=db.query(models.Ocena).count())

@app.get("/admin/korisnici", response_model=list[schemas.KorisnikAdmin])
def list_users(q: str = "", samo_banovani: bool = False, _: models.User = Depends(moderator),
               db: Session = Depends(get_db)):
    U = models.User
    upit = db.query(U).filter(U.verifikovan.is_(True))
    if q.strip():
        t = f"%{q.strip()}%"
        upit = upit.filter(or_(U.ime.ilike(t), U.email.ilike(t), U.anon_code.ilike(t)))
    if samo_banovani:
        upit = upit.filter(U.banovan_do > sad())
    return [korisnik_admin(db, u) for u in upit.order_by(U.created_at.desc()).limit(100)]

def meta_moderacije(db: Session, mod: models.User, id: int) -> models.User:
    """Niko ne moderiše sebe ni admina; moderator ne moderiše drugog moderatora."""
    cilj = get_or_404(db, models.User, id)
    if cilj.id == mod.id:
        raise HTTPException(400, "Ne možeš to da uradiš sebi")
    if uloga_od(cilj) == "admin" or (uloga_od(cilj) == "moderator" and uloga_od(mod) != "admin"):
        raise HTTPException(403, "Ne možeš da moderišeš ovog korisnika")
    return cilj

@app.post("/admin/korisnici/{id}/ban", response_model=schemas.KorisnikAdmin)
def ban_user(id: int, data: schemas.BanIn, mod: models.User = Depends(moderator), db: Session = Depends(get_db)):
    """Zabrana na N dana ili trajno. Korisnik odmah gubi pristup, a mentori, signali i radionice mu se ne vide."""
    cilj = meta_moderacije(db, mod, id)
    cilj.banovan_do = TRAJNO if data.dana is None else sad() + timedelta(days=data.dana)
    cilj.ban_razlog = data.razlog.strip()
    # sesije ostaju: current_user ih odbija dok traje ban i korisnik vidi razlog
    db.query(models.Prijava).filter_by(korisnik_id=cilj.id, status="otvorena").update({"status": "resena"})
    zapisi(db, mod, "ban", cilj, f"{'Trajno' if data.dana is None else f'{data.dana} dana'} — {cilj.ban_razlog}")
    db.commit()
    return korisnik_admin(db, cilj)

@app.delete("/admin/korisnici/{id}/ban", response_model=schemas.KorisnikAdmin)
def unban_user(id: int, mod: models.User = Depends(moderator), db: Session = Depends(get_db)):
    cilj = meta_moderacije(db, mod, id)
    cilj.banovan_do = cilj.ban_razlog = None
    zapisi(db, mod, "skinut_ban", cilj)
    db.commit()
    return korisnik_admin(db, cilj)

@app.put("/admin/korisnici/{id}/uloga", response_model=schemas.KorisnikAdmin)
def set_role(id: int, data: schemas.UlogaIn, adm: models.User = Depends(admin), db: Session = Depends(get_db)):
    """Samo admin postavlja moderatore. Admini se ne postavljaju ovde, već preko ADMIN_EMAILS."""
    cilj = meta_moderacije(db, adm, id)
    if cilj.uloga != data.uloga:
        zapisi(db, adm, "uloga", cilj, f"{cilj.uloga} → {data.uloga}")
        cilj.uloga = data.uloga
        db.commit()
    return korisnik_admin(db, cilj)

@app.delete("/admin/korisnici/{id}")
def delete_user(id: int, adm: models.User = Depends(admin), db: Session = Depends(get_db)):
    cilj = meta_moderacije(db, adm, id)
    zapisi(db, adm, "obrisan_nalog", cilj)
    obrisi_grupe(db, cilj)
    db.delete(cilj)
    db.commit()
    return {"ok": True}

@app.get("/admin/prijave", response_model=list[schemas.PrijavaOut])
def list_reports(status: str = "otvorena", _: models.User = Depends(moderator), db: Session = Depends(get_db)):
    P = models.Prijava
    q = db.query(P) if status == "sve" else db.query(P).filter_by(status=status)
    return [schemas.PrijavaOut(id=p.id, korisnik=korisnik_admin(db, p.korisnik),
                               prijavio_code=p.prijavio.anon_code if p.prijavio else None,
                               gde=p.gde, razlog=p.razlog, dokaz=p.dokaz, status=p.status, created_at=p.created_at)
            for p in q.order_by(P.id.desc()).limit(200)]

@app.post("/admin/prijave/{id}/odbaci")
def dismiss_report(id: int, mod: models.User = Depends(moderator), db: Session = Depends(get_db)):
    p = get_or_404(db, models.Prijava, id)
    if p.status != "otvorena":
        raise HTTPException(409, "Ova prijava je već rešena")
    p.status = "odbacena"
    zapisi(db, mod, "odbacena_prijava", p.korisnik, p.razlog)
    db.commit()
    return {"ok": True}

@app.delete("/admin/signali/{id}")
def remove_signal(id: int, mod: models.User = Depends(moderator), db: Session = Depends(get_db)):
    s = get_or_404(db, models.Signal, id)
    s.status = "otkazan"
    zapisi(db, mod, "uklonjen_signal", s.autor, s.naslov)
    db.commit()
    return {"ok": True}

@app.delete("/admin/radionice/{id}")
def remove_workshop(id: int, mod: models.User = Depends(moderator), db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    r.status = "otkazana"
    zapisi(db, mod, "otkazana_radionica", r.mentor, r.naslov)
    db.commit()
    return {"ok": True}

@app.get("/admin/dnevnik", response_model=list[schemas.ModAkcijaOut])
def mod_log(_: models.User = Depends(moderator), db: Session = Depends(get_db)):
    return db.query(models.ModAkcija).order_by(models.ModAkcija.id.desc()).limit(200).all()

# ---------- mentori (strana Signali, mod Učenik) ----------
# shortcut: keš u memoriji jednog procesa; kad mentora bude hiljadu+, poene računati jednim upitom sa JOIN-ovima
STAT_KES: dict[int, tuple[float, schemas.Statistika]] = {}

def statistika_kes(db: Session, m: models.User) -> schemas.Statistika:
    """Poeni na karticama u spisku mentora smeju kasniti do 30 s (statistika je ~8 upita po mentoru)."""
    t, s = STAT_KES.get(m.id, (0.0, None))
    if time.monotonic() - t > 30:
        s = statistika(db, m)
        STAT_KES[m.id] = (time.monotonic(), s)
    return s

@app.get("/mentori", response_model=list[schemas.MentorKartica])
def list_mentori(oblast: str | None = None, nivo: schemas.Nivo | None = None,
                 stil: schemas.Stil | None = None, samo_verifikovani: bool = False,
                 user: models.User | None = Depends(optional_user), db: Session = Depends(get_db)):
    """Anonimni mentori. Prijavljenom korisniku sa izabranom oblašću sortira po skoru."""
    V = models.Vestina
    q = db.query(models.User).join(V, V.user_id == models.User.id).filter(V.uloga == "predaje", nije_banovan())
    o = oblast_po_slugu(db, oblast) if oblast else None
    if o:
        q = q.filter(V.oblast_id == o.id)
    if nivo:
        q = q.filter(V.nivo == nivo)
    if samo_verifikovani:
        q = q.filter(V.verifikacija == "potvrdjena")
    if stil:
        q = q.join(models.VibeProfil).filter(models.VibeProfil.stil == stil)
    if user:
        q = q.filter(models.User.id != user.id)
    kartice = []
    q = q.options(selectinload(models.User.vestine).selectinload(V.oblast), selectinload(models.User.profil))
    for m in q.distinct().all():
        k = schemas.MentorKartica.model_validate(m)
        k.statistika = statistika_kes(db, m)
        if user and o:
            k.skor = skor(user, m, o.id)
        kartice.append(k)
    kartice.sort(key=lambda k: (k.skor or 0, k.statistika.poeni), reverse=True)
    return kartice

@app.get("/mentori/{code}", response_model=schemas.MentorProfil)
def mentor_profile(code: str, user: models.User | None = Depends(optional_user), db: Session = Depends(get_db)):
    """Javni profil mentora — i dalje bez imena, škole i grada."""
    m = db.query(models.User).filter_by(anon_code=code).first()
    if not m or je_banovan(m) or not any(v.uloga == "predaje" for v in m.vestine):
        raise HTTPException(404, "Mentor ne postoji")
    st = statistika(db, m)
    ocene = ocene_po_uceniku(db, m.id)[::-1]   # svaki učenik jednom, najnovije prvo
    pohvale: dict[str, int] = {}
    komentari: list[str] = []
    if len(ocene) >= MIN_OCENA:   # pojedinačne ocene se ne pokazuju pre proseka, da se ne pogodi ko je šta dao
        for o in ocene:
            for p in lista(o.pohvale):
                pohvale[p] = pohvale.get(p, 0) + 1
            if o.komentar:
                komentari.append(o.komentar)
    K, R = models.Kurs, models.Radionica
    kursevi = db.query(K).filter(K.mentor_id == m.id, K.status == "aktivan").order_by(K.id.desc()).all()
    radionice = db.query(R).filter(R.mentor_id == m.id, R.status.in_(["otvorena", "popunjena"]), R.vreme >= sad()) \
        .order_by(R.vreme).all()
    return schemas.MentorProfil(
        **schemas.MentorKartica.model_validate(m).model_dump(exclude={"statistika", "skor"}), statistika=st,
        broj_casova=len(odrzani_casovi(db, models.Mentorstvo.mentor_id == m.id)),
        pohvale=dict(sorted(pohvale.items(), key=lambda x: -x[1])), komentari=komentari[:10],
        kursevi=[kurs_out(k, user) for k in kursevi], radionice=[radionica_out(r, user) for r in radionice])

@app.get("/javno/statistika", response_model=schemas.JavnaStatistika)
def public_stats(db: Session = Depends(get_db)):
    """Brojevi za početnu stranu."""
    V = models.Vestina
    mentora = db.query(models.User.id).join(V, V.user_id == models.User.id) \
        .filter(V.uloga == "predaje", nije_banovan()).distinct().count()
    R = models.Radionica
    return schemas.JavnaStatistika(
        mentora=mentora,
        kurseva=db.query(models.Kurs).filter_by(status="aktivan").count(),
        casova=len(odrzani_casovi(db)) + db.query(R).filter_by(status="odrzana").count(),
        radionica=db.query(R).filter(R.status != "otkazana").count(),
        signala=db.query(models.Signal).filter_by(status="otvoren").count())

# ---------- signali ----------
def vestine_ucenika(u: models.User) -> list[str]:
    """Iz ankete: šta učenik već zna — uže teme, a za oblast bez tema sam naziv oblasti."""
    out = []
    for v in u.vestine:
        if v.uloga == "zna":
            out += [x.strip() for x in v.teme.split(",") if x.strip()] or [v.oblast.naziv]
    return list(dict.fromkeys(out))

def teme_mentora(mentor: models.User, oblast_id: int) -> set[str]:
    """Uže teme koje mentor predaje ili zna u toj oblasti (iz ankete i potvrde), mala slova."""
    return {t.lower() for v in mentor.vestine if v.oblast_id == oblast_id and v.uloga in ("predaje", "zna")
            for t in lista(v.teme)}

def signal_za_mentora(s: models.Signal, mentor: models.User | None) -> bool:
    """Signal ide mentoru te oblasti; ako i signal i mentor imaju uže teme, bar jedna mora da se poklopi."""
    if mentor is None:
        return False
    oznake, moje = {t.lower() for t in lista(s.teme)}, teme_mentora(mentor, s.oblast_id)
    return not oznake or not moje or bool(oznake & moje)

def signal_out(s: models.Signal, mentor: models.User | None = None) -> schemas.SignalOut:
    out = schemas.SignalOut(id=s.id, oblast=s.oblast, naslov=s.naslov, opis=s.opis, nivo=s.nivo,
                            status=s.status, created_at=s.created_at, autor_code=s.autor.anon_code, teme=lista(s.teme),
                            autor_vestine=vestine_ucenika(s.autor), grupa_id=s.grupa_id)
    if mentor is not None:   # na tabli mentora: oznake signala koje mentor zna (mala slova)
        out.iste_teme = sorted({t.lower() for t in lista(s.teme)} & teme_mentora(mentor, s.oblast_id))
    return out

MAX_OTVORENIH_SIGNALA = 5

@app.post("/signali", response_model=schemas.SignalOut)
def create_signal(data: schemas.SignalIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    user.mod = "ucenik"   # signal je radnja učenika: ko ga pošalje, prelazi u režim Učenik (isti nalog može biti i mentor)
    o = oblast_po_slugu(db, data.oblast)
    naslov = data.naslov.strip() or ", ".join(data.teme) or data.opis.strip()[:80] or o.naziv
    if not data.opis.strip() and not data.teme and not data.naslov.strip():
        raise HTTPException(422, "Izaberi bar jednu oznaku ili napiši šta ti treba")
    # svaki signal obaveštava sve mentore iz oblasti, pa jedan nalog ne sme da ih zatrpa
    if db.query(models.Signal).filter_by(user_id=user.id, status="otvoren").count() >= MAX_OTVORENIH_SIGNALA:
        raise HTTPException(429, f"Imaš već {MAX_OTVORENIH_SIGNALA} otvorenih signala. Sačekaj odgovor ili otkaži neki.")
    s = models.Signal(user_id=user.id, oblast_id=o.id, naslov=naslov[:160], opis=data.opis.strip(), nivo=data.nivo,
                      teme=", ".join(data.teme))
    db.add(s)
    db.flush()
    # mentori koji su potvrdili ovu oblast i čije se teme poklapaju dobiju obaveštenje
    for m in db.query(models.User).join(models.Vestina, models.Vestina.user_id == models.User.id) \
               .filter(models.Vestina.oblast_id == o.id, models.Vestina.uloga == "predaje",
                       models.User.id != user.id, nije_banovan()).options(selectinload(models.User.vestine)).distinct():
        if signal_za_mentora(s, m):
            db.add(models.Obavestenje(user_id=m.id, tip="signal",
                                      tekst=f"Novi signal iz oblasti {o.naziv}: {naslov}"[:300]))
    db.commit()
    return signal_out(s)

@app.get("/signali/moji", response_model=list[schemas.SignalOut])
def my_signals(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    q = db.query(models.Signal).filter_by(user_id=user.id).order_by(models.Signal.created_at.desc())
    return [signal_out(s) for s in q]

@app.get("/signali/tabla", response_model=list[schemas.SignalOut])
def signal_board(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Tabla mentora: otvoreni signali u oblastima koje mentor predaje."""
    if user.mod != "mentor":
        return []
    oblasti = [v.oblast_id for v in user.vestine if v.uloga == "predaje"]
    S = models.Signal
    q = db.query(S).join(models.User, S.user_id == models.User.id) \
          .filter(S.status == "otvoren", S.oblast_id.in_(oblasti), S.user_id != user.id, nije_banovan()) \
          .order_by(S.created_at.desc()) \
          .options(selectinload(S.autor).selectinload(models.User.vestine), selectinload(S.autor).selectinload(models.User.profil))
    if not oblasti:
        return []
    kandidati = [s for s in q if signal_za_mentora(s, user)]
    # najbolje poklapanje (nivo, stil, iste teme) prvo; sort je stabilan, pa jednaki ostaju od najnovijeg
    return [signal_out(s, user) for s in sorted(kandidati, key=lambda s: skor(s.autor, user, s.oblast_id), reverse=True)]

@app.post("/signali/{id}/otkazi", response_model=schemas.SignalOut)
def cancel_signal(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    s = get_or_404(db, models.Signal, id)
    if s.user_id != user.id:
        raise HTTPException(403, "Možeš da otkažeš samo svoj signal")
    if s.status != "otvoren":
        raise HTTPException(409, "Signal više nije otvoren")
    s.status = "otkazan"
    db.commit()
    return signal_out(s)

@app.post("/signali/{id}/prihvati", response_model=schemas.MentorstvoOut)
def accept_signal(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Mentor prihvata signal → nastaje mentorstvo koje čeka potvrdu učenika."""
    s = get_or_404(db, models.Signal, id)
    if s.status != "otvoren":
        raise HTTPException(409, "Signal je već preuzet ili zatvoren")
    if s.user_id == user.id:
        raise HTTPException(400, "Ne možeš prihvatiti svoj signal")
    if predaje(user, s.oblast_id) is None:
        raise HTTPException(403, "Signal prihvataš samo u oblasti koju predaješ")
    proveri_limit(db, user)
    user.mod = "mentor"
    M = models.Mentorstvo
    if db.query(M).filter(M.ucenik_id == s.user_id, M.mentor_id == user.id, M.oblast_id == s.oblast_id,
                          M.status.in_(["ceka", "aktivno"])).first():
        raise HTTPException(409, "Sa ovim učenikom već imaš otvoreno mentorstvo u ovoj oblasti — nastavite tamo")
    m = models.Mentorstvo(ucenik_id=s.user_id, mentor_id=user.id, oblast_id=s.oblast_id, signal_id=s.id,
                          pokrenuo="mentor", skor=skor(s.autor, user, s.oblast_id), mentor_prihvatio_at=sad())
    s.status = "preuzet"
    db.add(m)
    db.flush()
    obavesti(db, s.user_id, "mentorstvo", f"Mentor {user.anon_code} je prihvatio tvoj signal „{s.naslov}“. Potvrdi da otključate kontakt.", m.id)
    db.commit()
    return mentorstvo_out(m, user)

# ---------- mentorstva (obostrano prihvatanje → otključavanje kontakta) ----------
def obavesti(db: Session, user_id: int, tip: str, tekst: str, mentorstvo_id: int | None = None):
    db.add(models.Obavestenje(user_id=user_id, tip=tip, tekst=tekst[:300], mentorstvo_id=mentorstvo_id))

def su_prijatelji(db: Session, a: int, b: int) -> bool:
    P = models.Prijateljstvo
    return db.query(P).filter(P.status == "prihvaceno", or_(and_(P.od_id == a, P.za_id == b),
                                                             and_(P.od_id == b, P.za_id == a))).first() is not None

def ko_salje(db: Session, autor: models.User, primalac_id: int) -> str:
    """U zvoncetu prijatelj vidi ime pošiljaoca (kao u porukama), ostali samo šifru."""
    return f"{autor.ime} ({autor.anon_code})" if su_prijatelji(db, autor.id, primalac_id) else autor.anon_code

def tekst_poruke(od: str, tekst: str) -> str:
    pregled = tekst if len(tekst) <= 120 else tekst[:119] + "…"
    return f"Nova poruka od {od}: „{pregled}“"[:300]

def obavesti_poruka(db: Session, user_id: int, od: str, p, *, mentorstvo_id: int | None = None,
                    prijateljstvo_id: int | None = None, grupa_id: int | None = None):
    """Jedno nepročitano obaveštenje po razgovoru; nova poruka mu samo osveži pregled i vreme."""
    db.flush()   # p.id
    O = models.Obavestenje
    # jedan UPDATE umesto čitanja pa izmene: ako druga strana baš tad otvori razgovor (obriše obaveštenje), ne pada
    if not db.query(O).filter_by(user_id=user_id, tip="poruka", procitano=False, mentorstvo_id=mentorstvo_id,
                                 prijateljstvo_id=prijateljstvo_id, grupa_id=grupa_id) \
             .update({"tekst": tekst_poruke(od, p.tekst), "created_at": sad()}, synchronize_session=False):
        db.add(O(user_id=user_id, tip="poruka", tekst=tekst_poruke(od, p.tekst), mentorstvo_id=mentorstvo_id,
                 prijateljstvo_id=prijateljstvo_id, grupa_id=grupa_id, poruka_od=p.id))

def osvezi_obavestenja(db: Session, Model, uslov, od, **razgovor):
    """Posle brisanja poruka za sve: obaveštenje pokazuje poslednju preostalu nepročitanu poruku ili nestaje."""
    O = models.Obavestenje
    for o in db.query(O).filter_by(tip="poruka", procitano=False, **razgovor).all():
        p = db.query(Model).filter(uslov, Model.id >= (o.poruka_od or 0), Model.autor_id != o.user_id) \
              .order_by(Model.id.desc()).first()
        if p is None:
            db.delete(o)
        else:
            o.tekst = tekst_poruke(od(p.autor_id, o.user_id), p.tekst)

def od_mentorstvo(db: Session, m):
    return lambda autor_id, za: f"{ko_salje(db, db.get(models.User, autor_id), za)} · {m.oblast.naziv}"

def od_grupa(db: Session, g):
    return lambda autor_id, za: f"{'mentora ' if autor_id == g.mentor_id else ''}{ko_salje(db, db.get(models.User, autor_id), za)} · {g.naslov}"

def druga_strana(m: models.Mentorstvo, ja: models.User) -> models.User:
    return m.mentor if ja.id == m.ucenik_id else m.ucenik
def mentorstvo_out(m: models.Mentorstvo, ja: models.User) -> schemas.MentorstvoOut:
    ja_ucenik = m.ucenik_id == ja.id
    drugi = m.mentor if ja_ucenik else m.ucenik
    otkljucano = m.otkljucano_at is not None
    return schemas.MentorstvoOut(
        id=m.id, oblast=m.oblast, status=m.status, pokrenuo=m.pokrenuo,
        moja_uloga="ucenik" if ja_ucenik else "mentor", skor=m.skor,
        ucenik_prihvatio=m.ucenik_prihvatio_at is not None, mentor_prihvatio=m.mentor_prihvatio_at is not None,
        otkljucano=otkljucano, druga_strana_code=drugi.anon_code,
        druga_strana=schemas.Kontakt.model_validate(drugi) if otkljucano else None,
        signal_id=m.signal_id, termini=m.termini if otkljucano else [], created_at=m.created_at,
        # nepročitane: obaveštenje o poruci se briše kad se razgovor otvori
        broj_poruka=object_session(m).query(models.Obavestenje).filter_by(user_id=ja.id, mentorstvo_id=m.id, tip="poruka").count() if otkljucano else 0,
        ocenjeno=object_session(m).query(models.Ocena).filter_by(grupa_id=m.id).first() is not None)

def moje_mentorstvo(db: Session, id: int, user: models.User) -> models.Mentorstvo:
    m = db.get(models.Mentorstvo, id)
    if not m or user.id not in (m.ucenik_id, m.mentor_id):
        raise HTTPException(404, "Mentorstvo ne postoji")
    return m

@app.get("/mentorstva", response_model=list[schemas.MentorstvoOut])
def list_mentorstva(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    M = models.Mentorstvo
    q = db.query(M).filter(or_(M.ucenik_id == user.id, M.mentor_id == user.id)).order_by(M.created_at.desc())
    return [mentorstvo_out(m, user) for m in q]

@app.post("/mentorstva", response_model=schemas.MentorstvoOut)
def request_mentorstvo(data: schemas.MentorstvoIn, user: models.User = Depends(current_user),
                       db: Session = Depends(get_db)):
    """Učenik traži mentorstvo od anonimnog mentora (po šifri)."""
    mentor = db.query(models.User).filter_by(anon_code=data.mentor_code).first()
    if not mentor or mentor.id == user.id or je_banovan(mentor):
        raise HTTPException(404, "Mentor ne postoji")
    o = oblast_po_slugu(db, data.oblast)
    if not predaje(mentor, o.id):
        raise HTTPException(400, "Mentor ne predaje ovu oblast")
    M = models.Mentorstvo
    if db.query(M).filter(M.ucenik_id == user.id, M.mentor_id == mentor.id, M.oblast_id == o.id,
                          M.status.in_(["ceka", "aktivno"])).first():
        raise HTTPException(409, "Zahtev već postoji")
    m = M(ucenik_id=user.id, mentor_id=mentor.id, oblast_id=o.id, pokrenuo="ucenik",
          skor=skor(user, mentor, o.id), ucenik_prihvatio_at=sad())
    db.add(m)
    db.flush()
    obavesti(db, mentor.id, "mentorstvo", f"Učenik {user.anon_code} traži mentorstvo — {o.naziv}.", m.id)
    db.commit()
    return mentorstvo_out(m, user)

@app.get("/mentorstva/{id}", response_model=schemas.MentorstvoOut)
def get_mentorstvo(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    return mentorstvo_out(moje_mentorstvo(db, id, user), user)

@app.post("/mentorstva/{id}/prihvati", response_model=schemas.MentorstvoOut)
def accept_mentorstvo(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    if m.status != "ceka":
        raise HTTPException(409, "Mentorstvo nije na čekanju")
    if user.id == m.ucenik_id:
        m.ucenik_prihvatio_at = m.ucenik_prihvatio_at or sad()
    else:
        if m.mentor_prihvatio_at is None:   # zahtev učenika: i ovde važi ograničenje novog mentora
            proveri_limit(db, user, osim=m.id)
        m.mentor_prihvatio_at = m.mentor_prihvatio_at or sad()
    if m.ucenik_prihvatio_at and m.mentor_prihvatio_at:
        m.status, m.otkljucano_at = "aktivno", sad()   # oboje prihvatili → identitet se otkriva
        obavesti(db, druga_strana(m, user).id, "mentorstvo",
                 f"{user.anon_code} je prihvatio mentorstvo ({m.oblast.naziv}). Kontakt je otključan.", m.id)
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/odbij", response_model=schemas.MentorstvoOut)
def decline_mentorstvo(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    if m.status != "ceka":
        raise HTTPException(409, "Mentorstvo nije na čekanju")
    m.status = "odbijeno"
    if m.signal_id:   # odbijen signal se vraća na tablu
        s = db.get(models.Signal, m.signal_id)
        if s and s.status == "preuzet":
            s.status = "otvoren"
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/zavrsi", response_model=schemas.MentorstvoOut)
def end_mentorstvo(id: int, data: schemas.ZavrsiIn | None = None, user: models.User = Depends(current_user),
                   db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    if m.mentor_id != user.id:
        raise HTTPException(403, "Mentorstvo završava mentor")
    if m.status != "aktivno":
        raise HTTPException(409, "Mentorstvo nije aktivno")
    if data and data.resenje.strip():   # mentor upisuje rešenje u Arhivu signala, samo pod šiframa
        s = db.get(models.Signal, m.signal_id) if m.signal_id else None
        problem = data.problem.strip() or (s and (s.opis.strip() or s.naslov)) or ""
        if not problem:
            raise HTTPException(422, "Napiši ukratko koji je bio problem učenika")
        if len(data.resenje.strip()) < 20:
            raise HTTPException(422, "Rešenje je prekratko: opiši bar u jednoj rečenici kako si pomogao")
        db.add(models.ArhivaSignala(oblast_id=m.oblast_id, teme=s.teme if s else "", problem=problem, resenje=data.resenje.strip(),
                                    mentorstvo_id=m.id, ucenik_code=m.ucenik.anon_code, mentor_code=m.mentor.anon_code))
    m.status = "zavrseno"
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/ocena", response_model=schemas.MentorstvoOut)
def rate_mentorstvo(id: int, data: schemas.OcenaIn, user: models.User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """Učenik ocenjuje mentora jednom, tek kad je mentorstvo završeno."""
    m = moje_mentorstvo(db, id, user)
    if user.id != m.ucenik_id:
        raise HTTPException(403, "Ocenjuje samo učenik")
    if m.status != "zavrseno" and not any(t.status == "odrzan" for t in m.termini):
        raise HTTPException(409, "Mentora ocenjuješ posle održanog časa")
    if db.query(models.Ocena).filter_by(grupa_id=m.id).first():
        raise HTTPException(409, "Već si ocenio ovo mentorstvo")
    db.add(models.Ocena(ucenik_id=user.id, mentor_id=m.mentor_id, grupa_id=m.id, zvezdice=data.zvezdice,
                        pohvale=",".join(data.pohvale), komentar=data.komentar.strip()))
    db.commit()
    return mentorstvo_out(m, user)

# ---------- termini: mentor predloži 1–3, učenik izabere jedan, posle časa „održan“ ----------
def termin_od(db: Session, m: models.Mentorstvo, termin_id: int) -> models.Termin:
    t = db.get(models.Termin, termin_id)
    if not t or t.grupa_id != m.id:
        raise HTTPException(404, "Termin ne postoji")
    return t

try:
    from zoneinfo import ZoneInfo
    BG = ZoneInfo("Europe/Belgrade")
except Exception:   # shortcut: bez tzdata tekst obaveštenja ide u UTC; frontend ionako prikazuje lokalno vreme
    BG = timezone.utc
fmt_termin = lambda t: f"{t.vreme.replace(tzinfo=timezone.utc).astimezone(BG):%d.%m. u %H:%M}"

@app.post("/mentorstva/{id}/termini", response_model=schemas.MentorstvoOut)
def propose_termini(id: int, data: schemas.TerminiIn, user: models.User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """Mentor predlaže termine; novi predlog zamenjuje stare nepotvrđene."""
    m = moje_mentorstvo(db, id, user)
    if user.id != m.mentor_id:
        raise HTTPException(403, "Termine predlaže mentor")
    if m.status != "aktivno":
        raise HTTPException(409, "Termin se dogovara tek posle otključavanja")
    if any(u_utc(t.vreme) <= sad() for t in data.termini):
        raise HTTPException(400, "Termin mora biti u budućnosti")
    for t in m.termini:
        if t.status == "predlozen":
            t.status = "otkazan"
    for t in data.termini:
        m.termini.append(models.Termin(vreme=u_utc(t.vreme), trajanje_min=t.trajanje_min, nacin=t.nacin,
                                       mesto=t.mesto.strip(), napomena=t.napomena.strip()))
    obavesti(db, m.ucenik_id, "termin", f"Mentor {user.anon_code} je predložio {len(data.termini)} termin(a) — izaberi jedan.", m.id)
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/termini/odbij", response_model=schemas.MentorstvoOut)
def decline_termini(id: int, data: schemas.OdbijTermineIn, user: models.User = Depends(current_user),
                    db: Session = Depends(get_db)):
    """Učeniku ne odgovara nijedan predloženi termin; poruka ide u razgovor."""
    m = moje_mentorstvo(db, id, user)
    if user.id != m.ucenik_id:
        raise HTTPException(403, "Termine bira učenik")
    predlozeni = [t for t in m.termini if t.status == "predlozen"]
    if not predlozeni:
        raise HTTPException(409, "Nema predloženih termina")
    for t in predlozeni:
        t.status = "odbijen"
    if data.poruka.strip():
        db.add(models.Poruka(grupa_id=m.id, autor_id=user.id, tekst="Termini mi ne odgovaraju: " + data.poruka.strip()))
    obavesti(db, m.mentor_id, "termin", f"Učeniku {user.anon_code} ne odgovaraju predloženi termini. Predloži nove.", m.id)
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/termini/{termin_id}/potvrdi", response_model=schemas.MentorstvoOut)
def confirm_termin(id: int, termin_id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    if user.id != m.ucenik_id:
        raise HTTPException(403, "Termin bira učenik")
    t = termin_od(db, m, termin_id)
    if t.status != "predlozen":
        raise HTTPException(409, "Termin nije predložen")
    for x in m.termini:
        if x.status == "predlozen":
            x.status = "odbijen"
    t.status = "potvrdjen"
    obavesti(db, m.mentor_id, "termin", f"Učenik {user.anon_code} je potvrdio termin {fmt_termin(t)}.", m.id)
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/termini/{termin_id}/otkazi", response_model=schemas.MentorstvoOut)
def cancel_termin(id: int, termin_id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    t = termin_od(db, m, termin_id)
    if t.status not in ("predlozen", "potvrdjen"):
        raise HTTPException(409, "Ovaj termin se ne može otkazati")
    t.status = "otkazan"
    obavesti(db, druga_strana(m, user).id, "termin", f"{user.anon_code} je otkazao termin {fmt_termin(t)}.", m.id)
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/termini/{termin_id}/odrzan", response_model=schemas.MentorstvoOut)
def termin_held(id: int, termin_id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Posle časa učenik potvrđuje da je održan (mentor ne može sam sebi da da poene), pa može da oceni."""
    m = moje_mentorstvo(db, id, user)
    if user.id != m.ucenik_id:
        raise HTTPException(403, "Da je čas održan potvrđuje učenik")
    t = termin_od(db, m, termin_id)
    if t.status != "potvrdjen":
        raise HTTPException(409, "Održan može biti samo potvrđen termin")
    if t.vreme > sad():
        raise HTTPException(409, "Čas još nije počeo")
    t.status = "odrzan"
    db.commit()
    return mentorstvo_out(m, user)

# ---------- poruke u mentorstvu ----------
def otkljucano_mentorstvo(db: Session, id: int, user: models.User) -> models.Mentorstvo:
    m = moje_mentorstvo(db, id, user)
    if m.otkljucano_at is None:
        raise HTTPException(409, "Poruke se otključavaju kad oboje prihvatite mentorstvo")
    return m

@app.get("/mentorstva/{id}/poruke", response_model=list[schemas.PorukaOut])
def list_poruke(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    m = otkljucano_mentorstvo(db, id, user)
    P = models.Poruka
    q = db.query(P).filter(P.grupa_id == m.id, P.id.notin_(skrivene(db, user, "mentorstvo"))) \
          .order_by(P.id.desc()).limit(200).all()
    # otvaranje razgovora = pročitana obaveštenja o porukama iz njega
    db.query(models.Obavestenje).filter_by(user_id=user.id, mentorstvo_id=m.id, tip="poruka").delete()
    db.commit()
    return [schemas.PorukaOut(id=p.id, tekst=p.tekst, moja=p.autor_id == user.id, created_at=p.created_at) for p in reversed(q)]

@app.post("/mentorstva/{id}/poruke", response_model=schemas.PorukaOut)
def send_poruka(id: int, data: schemas.PorukaIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    m = otkljucano_mentorstvo(db, id, user)
    if m.status != "aktivno":   # završeno: stare poruke se samo čitaju
        raise HTTPException(409, "Mentorstvo je završeno — poruke možeš samo da čitaš")
    tekst = data.tekst.strip()
    if not tekst:
        raise HTTPException(400, "Poruka je prazna")
    p = models.Poruka(grupa_id=m.id, autor_id=user.id, tekst=tekst)
    db.add(p)
    # šifra, a ime samo ako su prijatelji
    obavesti_poruka(db, druga_strana(m, user).id, od_mentorstvo(db, m)(user.id, druga_strana(m, user).id), p, mentorstvo_id=m.id)
    db.commit()
    return schemas.PorukaOut(id=p.id, tekst=p.tekst, moja=True, created_at=p.created_at)

# ---------- arhiva signala (anonimna baza znanja) ----------
def arhiva_dokumenti(upit, sa_resenjem: bool) -> dict[int, tuple[slicnost.Dokument, models.ArhivaSignala]]:
    """Upisi arhive kao dokumenti za slicnost.py; pretraga gleda i rešenje, prepoznavanje samo pitanje i oznake."""
    # shortcut: sve se računa u Pythonu nad najnovijih 1000 upisa; za mnogo više preći na pretragu u bazi (pg_trgm, tsvector)
    return {a.id: (slicnost.dokument(a.id, "", f"{a.problem} {a.resenje if sa_resenjem else ''} {a.teme}", a.problem), a)
            for a in upit.limit(1000)}

def arhiva_out(a: models.ArhivaSignala, ja: models.User) -> schemas.ArhivaOut:
    m = object_session(a).get(models.Mentorstvo, a.mentorstvo_id) if a.mentorstvo_id else None
    return schemas.ArhivaOut(id=a.id, oblast=a.oblast, teme=lista(a.teme), problem=a.problem, resenje=a.resenje,
                             ucenik_code=a.ucenik_code, mentor_code=a.mentor_code, primer=a.mentorstvo_id is None and not a.mentor_code,
                             moze_ukloniti=je_mod(ja) or (m is not None and ja.id in (m.ucenik_id, m.mentor_id)),
                             created_at=a.created_at)

@app.get("/arhiva", response_model=schemas.ArhivaListaOut)
def arhiva(q: str = "", oblast: str = "", user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    A = models.ArhivaSignala
    upit = db.query(A).order_by(A.id.desc())
    if oblast:
        upit = upit.filter(A.oblast_id == oblast_po_slugu(db, oblast).id)
    docs = arhiva_dokumenti(upit, sa_resenjem=True)
    nadjeni = slicnost.pretraga(q[:200], [d for d, _ in docs.values()])
    return schemas.ArhivaListaOut(ukupno=db.query(A).count(), stavke=[arhiva_out(docs[d.id][1], user) for d in nadjeni[:200]])

@app.post("/arhiva/slicni", response_model=list[schemas.SlicanOut])
def slicni_signali(data: schemas.SlicnostIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Dok učenik piše signal: najsličniji već rešeni signali iz iste oblasti (najviše 3, od 50%), sa rečima koje su se poklopile."""
    A = models.ArhivaSignala
    upit = db.query(A).order_by(A.id.desc())
    if data.oblast:
        upit = upit.filter(A.oblast_id == oblast_po_slugu(db, data.oblast).id)
    docs = arhiva_dokumenti(upit, sa_resenjem=False)
    return [schemas.SlicanOut(slicnost=round(100 * o), poklapanja=zasto, signal=arhiva_out(docs[d.id][1], user))
            for o, d, zasto in slicnost.najslicniji(data.tekst, data.teme, [d for d, _ in docs.values()])]

@app.delete("/arhiva/{id}")
def ukloni_iz_arhive(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Učenik i mentor tog mentorstva mogu da povuku svoj upis; moderator bilo koji."""
    a = get_or_404(db, models.ArhivaSignala, id)
    if not arhiva_out(a, user).moze_ukloniti:
        raise HTTPException(403, "Upis može da ukloni samo učenik ili mentor tog mentorstva")
    m = db.get(models.Mentorstvo, a.mentorstvo_id) if a.mentorstvo_id else None
    if je_mod(user) and not (m and user.id in (m.ucenik_id, m.mentor_id)):
        zapisi(db, user, "uklonjen_iz_arhive", m.mentor if m else None, a.problem)
    db.delete(a)
    db.commit()
    return {"ok": True}

# ---------- radionice ----------
def radionica_out(r: models.Radionica, ja: models.User | None) -> schemas.RadionicaOut:
    prijavljen = ja is not None and any(u.user_id == ja.id for u in r.ucenici)
    vidi_link = prijavljen or (ja is not None and r.mentor_id == ja.id)
    return schemas.RadionicaOut(
        id=r.id, oblast=r.oblast, naslov=r.naslov, opis=r.opis, nivo=r.nivo, vreme=r.vreme,
        trajanje_min=r.trajanje_min, min_ucesnika=r.min_ucesnika, max_ucesnika=r.max_ucesnika,
        broj_ucesnika=len(r.ucenici), status=r.status, mentor_code=r.mentor.anon_code,
        prijavljen=prijavljen, moja=ja is not None and r.mentor_id == ja.id,
        ocenjeno=ja is not None and object_session(r).query(models.Ocena)
            .filter_by(grupa_id=r.id, ucenik_id=ja.id).first() is not None,
        za_moj_signal=ja is not None and object_session(r).query(models.Signal)
            .filter_by(grupa_id=r.id, user_id=ja.id).first() is not None,
        link=r.link if vidi_link else None, uputstvo=r.uputstvo if vidi_link else None)

@app.get("/radionice", response_model=list[schemas.RadionicaOut])
def list_radionice(oblast: str | None = None, nivo: schemas.Nivo | None = None,
                   user: models.User | None = Depends(optional_user), db: Session = Depends(get_db)):
    R = models.Radionica
    q = db.query(R).join(models.User, R.mentor_id == models.User.id).filter(R.status != "otkazana", nije_banovan())
    if oblast:
        q = q.filter(R.oblast_id == oblast_po_slugu(db, oblast).id)
    if nivo:
        q = q.filter(R.nivo == nivo)
    return [radionica_out(r, user) for r in q.order_by(R.vreme)]

@app.post("/radionice", response_model=schemas.RadionicaOut)
def create_radionica(data: schemas.RadionicaIn, user: models.User = Depends(current_user),
                     db: Session = Depends(get_db)):
    o = oblast_po_slugu(db, data.oblast)
    moze_da_vodi(user, o.id, "Radionicu")
    if data.max_ucesnika < data.min_ucesnika:
        raise HTTPException(422, "max_ucesnika mora biti bar koliko min_ucesnika")
    r = models.Radionica(mentor_id=user.id, oblast_id=o.id,
                         **data.model_dump(exclude={"oblast", "vreme", "signali"}), vreme=u_utc(data.vreme))
    db.add(r)
    db.flush()
    # radionica od više sličnih signala: autori dobijaju poziv; signal ostaje otvoren dok se ne prijave
    for s in db.query(models.Signal).filter(models.Signal.id.in_(data.signali)):
        if s.status != "otvoren" or s.oblast_id != o.id or s.user_id == user.id or not signal_za_mentora(s, user):
            raise HTTPException(409, f"Signal „{s.naslov}“ više nije otvoren u ovoj oblasti")
        s.grupa_id = r.id
        db.add(models.Obavestenje(user_id=s.user_id, tip="radionica", grupa_id=r.id,
                                  tekst=f"Mentor {user.anon_code} je napravio radionicu „{r.naslov}“ za tvoj signal i još učenika sa istim pitanjem. Prijavi se."[:300]))
    db.commit()
    return radionica_out(r, user)

@app.patch("/radionice/{id}", response_model=schemas.RadionicaOut)
def edit_radionica(id: int, data: schemas.RadionicaIn, user: models.User = Depends(current_user),
                   db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    if r.mentor_id != user.id:
        raise HTTPException(403, "Radionicu menja samo mentor koji je vodi")
    if r.status not in ("otvorena", "popunjena"):
        raise HTTPException(409, "Održana ili otkazana radionica ne može da se menja")
    o = oblast_po_slugu(db, data.oblast)
    moze_da_vodi(user, o.id, "Radionicu")
    if data.max_ucesnika < max(data.min_ucesnika, len(r.ucenici)):
        raise HTTPException(422, f"Već je prijavljeno {len(r.ucenici)} učenika, pa mesta ne može biti manje")
    for k, v in data.model_dump(exclude={"oblast", "vreme", "signali"}).items():
        setattr(r, k, v)
    r.oblast_id, r.vreme = o.id, u_utc(data.vreme)
    r.status = "popunjena" if len(r.ucenici) >= r.max_ucesnika else "otvorena"
    db.commit()
    return radionica_out(r, user)

@app.post("/radionice/{id}/prijava", response_model=schemas.RadionicaOut)
def join_radionica(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    if r.mentor_id == user.id:
        raise HTTPException(400, "Ti vodiš ovu radionicu")
    if any(u.user_id == user.id for u in r.ucenici):
        return radionica_out(r, user)
    if r.status != "otvorena" or len(r.ucenici) >= r.max_ucesnika:
        raise HTTPException(409, "Radionica je popunjena ili zatvorena")
    r.ucenici.append(models.Clanstvo(user_id=user.id))
    if len(r.ucenici) >= r.max_ucesnika:
        r.status = "popunjena"
    # signal zbog kog je pozvan je rešen ovom radionicom
    db.query(models.Signal).filter_by(grupa_id=r.id, user_id=user.id, status="otvoren").update({"status": "preuzet"})
    db.commit()
    return radionica_out(r, user)

@app.delete("/radionice/{id}/prijava", response_model=schemas.RadionicaOut)
def leave_radionica(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    u = next((u for u in r.ucenici if u.user_id == user.id), None)
    if u:
        r.ucenici.remove(u)
        if r.status == "popunjena":
            r.status = "otvorena"
        db.query(models.Signal).filter_by(grupa_id=r.id, user_id=user.id, status="preuzet").update({"status": "otvoren"})
        db.commit()
    return radionica_out(r, user)

@app.post("/radionice/{id}/odrzana", response_model=schemas.RadionicaOut)
def workshop_held(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    if r.mentor_id != user.id:
        raise HTTPException(403, "Samo mentor radionice može da je označi kao održanu")
    if r.status not in ("otvorena", "popunjena"):
        raise HTTPException(409, "Radionica je već održana ili otkazana")
    r.status = "odrzana"
    db.commit()
    return radionica_out(r, user)

@app.post("/radionice/{id}/ocena", response_model=schemas.RadionicaOut)
def rate_workshop(id: int, data: schemas.OcenaIn, user: models.User = Depends(current_user),
                  db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    if not any(u.user_id == user.id for u in r.ucenici):
        raise HTTPException(403, "Ocenjuju samo učesnici radionice")
    if r.status != "odrzana":
        raise HTTPException(409, "Radionicu ocenjuješ kad je održana")
    if db.query(models.Ocena).filter_by(grupa_id=r.id, ucenik_id=user.id).first():
        raise HTTPException(409, "Već si ocenio ovu radionicu")
    db.add(models.Ocena(ucenik_id=user.id, mentor_id=r.mentor_id, grupa_id=r.id, zvezdice=data.zvezdice,
                        pohvale=",".join(data.pohvale), komentar=data.komentar.strip()))
    db.commit()
    return radionica_out(r, user)

# ---------- kursevi ----------
# Mentor objavi kurs; učenici kojima se anketa poklapa dobijaju obaveštenje (zvonce u meniju).
lista = lambda s: [x.strip() for x in (s or "").split(",") if x.strip()]

def interesovanja(ucenik: models.User, oblast_id: int) -> tuple[list[tuple[str, str]], bool]:
    """Šta učenik želi da uči u oblasti: oznake i nivo iz njegovih signala (i starih 'uci' zapisa ankete).
    Vraća ([(tema, nivo)], ima_li_interes_za_celu_oblast)."""
    db = object_session(ucenik)
    izvori = [(v.teme, v.nivo) for v in ucenik.vestine if v.uloga == "uci" and v.oblast_id == oblast_id]
    izvori += [(s.teme, s.nivo) for s in db.query(models.Signal).filter(
        models.Signal.user_id == ucenik.id, models.Signal.oblast_id == oblast_id,
        models.Signal.status.in_(("otvoren", "preuzet")))]
    teme = [(t, nivo) for teme_, nivo in izvori for t in lista(teme_)]
    return teme, bool(izvori) and any(not lista(teme_) for teme_, _ in izvori)

def poklapanje(k: models.Kurs, ucenik: models.User) -> list[str]:
    """Zašto se kurs poklapa sa onim što učenik želi da uči (oznake iz njegovih signala). Prazna lista = ne poklapa se.
    Uslov: učenik je tražio tu oblast, i ako i kurs i signal imaju oznake — bar jedna je ista."""
    if ucenik.id == k.mentor_id:
        return []
    teme, cela_oblast = interesovanja(ucenik, k.oblast_id)
    if not teme and not cela_oblast:
        return []
    kurs_teme, moje = lista(k.teme), {t.lower() for t, _ in teme}
    razlozi = [t for t in kurs_teme if t.lower() in moje]
    if not razlozi:
        if kurs_teme and moje and not cela_oblast:
            return []          # i kurs i učenik imaju oznake, ali nijedna nije ista
        razlozi = [k.oblast.naziv]
    if k.nivo in {n for _, n in teme}:
        razlozi.append("tvoj nivo")
    if ucenik.profil and set(lista(k.stilovi)) & set(lista(ucenik.profil.stil)):
        razlozi.append("tvoj stil učenja")
    return razlozi

def kurs_out(k: models.Kurs, ja: models.User | None, cls=schemas.KursOut, st: schemas.Statistika | None = None):
    upisan = ja is not None and any(u.user_id == ja.id for u in k.ucenici)
    moj = ja is not None and k.mentor_id == ja.id
    st = st or statistika(object_session(k), k.mentor)
    v = predaje(k.mentor, k.oblast_id)
    return cls(vodic=k.vodic, fajlovi=k.fajlovi, mentor_poeni=st.poeni, mentor_nivo=st.nivo,
               potvrdjen=v is not None and v.verifikacija == "potvrdjena",
               id=k.id, oblast=k.oblast, naslov=k.naslov, opis=k.opis, nivo=k.nivo, teme=lista(k.teme),
               stilovi=lista(k.stilovi), trajanje=k.trajanje, created_at=k.created_at,
               mentor_code=k.mentor.anon_code, broj_upisanih=len(k.ucenici), upisan=upisan, moj=moj,
               za_tebe=poklapanje(k, ja) if ja else [], link=k.link if (upisan or moj) else None)

def aktivan_kurs(db: Session, id: int) -> models.Kurs:
    k = get_or_404(db, models.Kurs, id)
    if k.status != "aktivan":
        raise HTTPException(404, "Kurs ne postoji")
    return k

@app.get("/kursevi", response_model=list[schemas.KursOut])
def list_kursevi(oblast: str | None = None, nivo: schemas.Nivo | None = None,
                 user: models.User | None = Depends(optional_user), db: Session = Depends(get_db)):
    K = models.Kurs
    q = db.query(K).join(models.User, K.mentor_id == models.User.id).filter(K.status == "aktivan", nije_banovan())
    if oblast:
        q = q.filter(K.oblast_id == oblast_po_slugu(db, oblast).id)
    if nivo:
        q = q.filter(K.nivo == nivo)
    statistike = {}   # jedan izračun poena po mentoru, ne po kursu
    def st(k):
        if k.mentor_id not in statistike:
            statistike[k.mentor_id] = statistika(db, k.mentor)
        return statistike[k.mentor_id]
    return [kurs_out(k, user, st=st(k)) for k in q.order_by(K.created_at.desc(), K.id.desc())]

def kurs_polja(data: schemas.KursIn) -> dict:
    return dict(naslov=data.naslov.strip(), opis=data.opis.strip(), nivo=data.nivo, teme=", ".join(data.teme),
                stilovi=",".join(data.stilovi), trajanje=data.trajanje.strip(),
                link=(data.link or "").strip() or None, vodic=data.vodic.strip())

@app.post("/kursevi", response_model=schemas.KursObjavljen)
def create_kurs(data: schemas.KursIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    o = oblast_po_slugu(db, data.oblast)
    # samo potvrđeni mentori: objava kursa šalje obaveštenja drugim ljudima, pa da ne postane spam
    moze_da_vodi(user, o.id, "Kurs")
    k = models.Kurs(mentor_id=user.id, oblast_id=o.id, **kurs_polja(data))
    db.add(k)
    db.flush()
    # ko je tražio ovu oblast (signal ili stara anketa) → proveri poklapanje i pošalji obaveštenje
    ids = {i for (i,) in db.query(models.Signal.user_id).filter(models.Signal.oblast_id == o.id, models.Signal.status.in_(("otvoren", "preuzet")))}
    ids |= {i for (i,) in db.query(models.Vestina.user_id).filter(models.Vestina.oblast_id == o.id, models.Vestina.uloga == "uci")}
    kandidati = db.query(models.User).filter(models.User.id.in_(ids), models.User.id != user.id,
                                             models.User.verifikovan.is_(True), nije_banovan())
    broj = 0
    for u in kandidati:
        razlozi = poklapanje(k, u)
        if razlozi:
            db.add(models.Obavestenje(user_id=u.id, kurs_id=k.id, tip="kurs",
                                      tekst=f"Novi kurs za tebe: {k.naslov} — poklapa se: {', '.join(razlozi)}"[:300]))
            broj += 1
    db.commit()
    out = kurs_out(k, user, schemas.KursObjavljen)
    out.obavesteno = broj
    return out

@app.patch("/kursevi/{id}", response_model=schemas.KursOut)
def edit_kurs(id: int, data: schemas.KursIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Izmena ne šalje nova obaveštenja (stižu samo pri objavi)."""
    k = aktivan_kurs(db, id)
    if k.mentor_id != user.id:
        raise HTTPException(403, "Kurs menja samo mentor koji ga je objavio")
    o = oblast_po_slugu(db, data.oblast)
    moze_da_vodi(user, o.id, "Kurs")
    k.oblast_id = o.id
    for polje, vrednost in kurs_polja(data).items():
        setattr(k, polje, vrednost)
    db.commit()
    db.refresh(k)
    return kurs_out(k, user)

@app.post("/kursevi/{id}/upis", response_model=schemas.KursOut)
def enroll_kurs(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    k = aktivan_kurs(db, id)
    if k.mentor_id == user.id:
        raise HTTPException(400, "Ovo je tvoj kurs")
    if not any(u.user_id == user.id for u in k.ucenici):
        k.ucenici.append(models.Clanstvo(user_id=user.id))
        db.commit()
    return kurs_out(k, user)

@app.delete("/kursevi/{id}/upis", response_model=schemas.KursOut)
def leave_kurs(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    k = aktivan_kurs(db, id)
    u = next((u for u in k.ucenici if u.user_id == user.id), None)
    if u:
        k.ucenici.remove(u)
        db.commit()
    return kurs_out(k, user)

@app.delete("/kursevi/{id}")
def remove_kurs(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Mentor uklanja svoj kurs; moderator bilo koji (upisuje se u dnevnik)."""
    k = aktivan_kurs(db, id)
    if k.mentor_id != user.id:
        if not je_mod(user):
            raise HTTPException(403, "Kurs uklanja samo mentor koji ga je objavio")
        zapisi(db, user, "uklonjen_kurs", k.mentor, k.naslov)
    k.status = "uklonjen"
    db.query(models.Obavestenje).filter_by(kurs_id=k.id).delete()
    db.commit()
    return {"ok": True}

# ---------- prilozi kursa (samo .pdf i .pptx) ----------
# Fajl stiže kao sirovo telo zahteva (bez multipart biblioteke); ime ide u ?naziv=.
MAX_FAJL = 10 * 1024 * 1024
MAX_FAJLOVA = 5
POTPIS = {"pdf": b"%PDF", "pptx": b"PK\x03\x04"}    # PDF zaglavlje; PPTX je ZIP
MIME = {"pdf": "application/pdf", "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation"}

@app.post("/kursevi/{id}/fajlovi", response_model=schemas.KursOut)
async def upload_fajl(id: int, naziv: str, request: Request, user: models.User = Depends(current_user),
                      db: Session = Depends(get_db)):
    k = aktivan_kurs(db, id)
    if k.mentor_id != user.id:
        raise HTTPException(403, "Priloge dodaje samo mentor koji je objavio kurs")
    tip = naziv.rsplit(".", 1)[-1].lower() if "." in naziv else ""
    if tip not in POTPIS:
        raise HTTPException(422, "Dozvoljeni su samo .pdf i .pptx fajlovi")
    if len(k.fajlovi) >= MAX_FAJLOVA:
        raise HTTPException(409, f"Kurs može da ima najviše {MAX_FAJLOVA} priloga")
    if int(request.headers.get("content-length") or 0) > MAX_FAJL:
        raise HTTPException(413, "Fajl je veći od 10 MB")
    sadrzaj = await request.body()
    if len(sadrzaj) > MAX_FAJL:
        raise HTTPException(413, "Fajl je veći od 10 MB")
    if not sadrzaj.startswith(POTPIS[tip]):
        raise HTTPException(422, f"Fajl nije ispravan .{tip}")
    ime = os.path.basename(naziv.replace("\\", "/")).strip()[:160] or f"prilog.{tip}"
    k.fajlovi.append(models.KursFajl(naziv=ime, tip=tip, velicina=len(sadrzaj), sadrzaj=sadrzaj))
    db.commit()
    return kurs_out(k, user)

@app.get("/kursevi/fajlovi/{fid}")
def download_fajl(fid: int, db: Session = Depends(get_db)):
    f = get_or_404(db, models.KursFajl, fid)
    aktivan_kurs(db, f.kurs_id)
    # PDF se otvara u browseru, PPTX se preuzima
    nacin = "inline" if f.tip == "pdf" else "attachment"
    return Response(f.sadrzaj, media_type=MIME[f.tip], headers={
        "Content-Disposition": f"{nacin}; filename*=UTF-8''{quote(f.naziv)}",
        "X-Content-Type-Options": "nosniff"})

@app.delete("/kursevi/fajlovi/{fid}", response_model=schemas.KursOut)
def delete_fajl(fid: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    f = get_or_404(db, models.KursFajl, fid)
    k = aktivan_kurs(db, f.kurs_id)
    if k.mentor_id != user.id:
        raise HTTPException(403, "Prilog briše samo mentor koji je objavio kurs")
    db.delete(f)
    db.commit()
    db.refresh(k)
    return kurs_out(k, user)

# ---------- obaveštenja ----------
@app.get("/obavestenja", response_model=schemas.ObavestenjaOut)
def my_notifications(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    O = models.Obavestenje
    stavke = db.query(O).filter(O.user_id == user.id).order_by(O.id.desc()).limit(30).all()
    neprocitano = db.query(O).filter(O.user_id == user.id, O.procitano.is_(False)).count()
    return schemas.ObavestenjaOut(neprocitano=neprocitano, stavke=stavke)

@app.post("/obavestenja/procitana")
def mark_read(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    db.query(models.Obavestenje).filter_by(user_id=user.id, procitano=False).update({"procitano": True})
    db.commit()
    return {"ok": True}

@app.delete("/obavestenja")
def clear_notifications(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Očisti zvonce: briše sva moja obaveštenja (poruke ostaju u razgovorima)."""
    n = db.query(models.Obavestenje).filter_by(user_id=user.id).delete()
    db.commit()
    return {"obrisano": n}

# ---------- prijatelji (vršnjaci) i razgovori ----------
def prijateljstvo_moje(db: Session, id: int, user: models.User) -> models.Prijateljstvo:
    r = get_or_404(db, models.Prijateljstvo, id)
    if user.id not in (r.od_id, r.za_id):
        raise HTTPException(404, "Ne postoji")
    return r

def prijatelj_out(r: models.Prijateljstvo, ja: models.User) -> schemas.PrijateljOut:
    smer = "primljen" if r.za_id == ja.id else "poslat"
    drugi = r.od if r.za_id == ja.id else r.za
    oblasti = list(dict.fromkeys(v.oblast.naziv for v in drugi.vestine))
    neprocitano = 0
    if r.status == "prihvaceno":
        neprocitano = object_session(r).query(models.PorukaPrijatelju) \
            .filter_by(prijateljstvo_id=r.id, procitana=False).filter(models.PorukaPrijatelju.autor_id != ja.id).count()
    return schemas.PrijateljOut(id=r.id, status=r.status, smer=smer, code=drugi.anon_code,
                                ime=drugi.ime if r.status == "prihvaceno" else None,   # ime tek kad oboje kažu „da“
                                oblasti=oblasti, neprocitano=neprocitano)

@app.get("/korisnici/{code}", response_model=schemas.KorisnikJavnoOut)
def javni_korisnik(code: str, db: Session = Depends(get_db)):
    """Mali profil učenika (ili bilo koga) po šifri: da mu se pošalje zahtev za prijateljstvo."""
    u = db.query(models.User).filter_by(anon_code=code.strip().upper()).first()
    if not u or je_banovan(u) or not u.verifikovan:
        raise HTTPException(404, "Nema naloga sa tom šifrom")
    return schemas.KorisnikJavnoOut(anon_code=u.anon_code, oblasti=list(dict.fromkeys(v.oblast.naziv for v in u.vestine)))

@app.post("/prijatelji", response_model=schemas.PrijateljOut)
def add_prijatelj(data: schemas.PrijateljIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    drugi = db.query(models.User).filter_by(anon_code=data.code.strip().upper()).first()
    if drugi is None or drugi.id == user.id or je_banovan(drugi):
        raise HTTPException(404, "Nema naloga sa tom šifrom")
    P = models.Prijateljstvo
    veza = db.query(P).filter(or_((P.od_id == user.id) & (P.za_id == drugi.id),
                                  (P.od_id == drugi.id) & (P.za_id == user.id))).first()
    if veza and veza.status == "prihvaceno":
        raise HTTPException(409, "Već ste prijatelji")
    if veza and veza.od_id == user.id:
        raise HTTPException(409, "Zahtev je već poslat")
    if veza:
        raise HTTPException(409, "Ta osoba ti je već poslala zahtev. Prihvati ga u listi.")
    r = P(od_id=user.id, za_id=drugi.id)
    db.add(r)
    obavesti(db, drugi.id, "prijatelj", f"{user.anon_code} ti šalje zahtev za prijateljstvo.")
    db.commit()
    return prijatelj_out(r, user)

@app.get("/prijatelji", response_model=list[schemas.PrijateljOut])
def list_prijatelji(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    P = models.Prijateljstvo
    veze = db.query(P).filter(or_(P.od_id == user.id, P.za_id == user.id)).order_by(P.id.desc()).all()
    return [prijatelj_out(r, user) for r in veze if not je_banovan(r.za if r.od_id == user.id else r.od)]

@app.post("/prijatelji/{id}/prihvati", response_model=schemas.PrijateljOut)
def accept_prijatelj(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    r = prijateljstvo_moje(db, id, user)
    if r.za_id != user.id or r.status != "ceka":
        raise HTTPException(409, "Zahtev možeš da prihvatiš samo ako je tebi poslat")
    r.status = "prihvaceno"
    db.commit()
    return prijatelj_out(r, user)

@app.delete("/prijatelji/{id}")
def remove_prijatelj(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Odbij primljen zahtev, otkaži poslat, ili prekini prijateljstvo (briše i razgovor)."""
    r = prijateljstvo_moje(db, id, user)
    db.delete(r)
    db.commit()
    return {"ok": True}

@app.get("/prijatelji/{id}/poruke", response_model=list[schemas.PorukaOut])
def list_poruke_prijatelju(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    r = prijateljstvo_moje(db, id, user)
    if r.status != "prihvaceno":
        raise HTTPException(409, "Razgovor se otključava kad prijateljstvo bude prihvaćeno")
    P = models.PorukaPrijatelju
    db.query(P).filter(P.prijateljstvo_id == r.id, P.autor_id != user.id, P.procitana.is_(False)).update({"procitana": True})
    db.query(models.Obavestenje).filter_by(user_id=user.id, prijateljstvo_id=r.id, tip="poruka").delete()
    q = db.query(P).filter(P.prijateljstvo_id == r.id, P.id.notin_(skrivene(db, user, "prijatelj"))) \
          .order_by(P.id.desc()).limit(200).all()
    db.commit()
    return [schemas.PorukaOut(id=p.id, tekst=p.tekst, moja=p.autor_id == user.id, created_at=p.created_at) for p in reversed(q)]

@app.post("/prijatelji/{id}/poruke", response_model=schemas.PorukaOut)
def send_poruka_prijatelju(id: int, data: schemas.PorukaPrijateljuIn, user: models.User = Depends(current_user),
                           db: Session = Depends(get_db)):
    r = prijateljstvo_moje(db, id, user)
    if r.status != "prihvaceno":
        raise HTTPException(409, "Razgovor se otključava kad prijateljstvo bude prihvaćeno")
    tekst = data.tekst.strip()
    if not tekst:
        raise HTTPException(400, "Poruka je prazna")
    p = models.PorukaPrijatelju(prijateljstvo_id=r.id, autor_id=user.id, tekst=tekst)
    db.add(p)
    obavesti_poruka(db, r.za_id if r.od_id == user.id else r.od_id, f"prijatelja {user.ime} ({user.anon_code})", p, prijateljstvo_id=r.id)
    db.commit()
    return schemas.PorukaOut(id=p.id, tekst=p.tekst, moja=True, created_at=p.created_at)

def skrivene(db: Session, user: models.User, vrsta: str):
    """Upit za id-jeve poruka koje je korisnik obrisao samo za sebe."""
    return db.query(models.SkrivenaPoruka.poruka_id).filter_by(user_id=user.id, vrsta=vrsta)

def obrisi_poruke(db: Session, user: models.User, vrsta: str, Model, uslov, data: schemas.BrisanjePorukaIn,
                  od=None, **razgovor) -> dict:
    """Za sve: samo autor, poruka se briše iz baze. Za mene: bilo koja poruka iz razgovora, skriva se samo meni."""
    ids = set(data.ids)
    poruke = db.query(Model).filter(Model.id.in_(ids), uslov).all()
    if len(poruke) != len(ids):
        raise HTTPException(404, "Neka od izabranih poruka ne postoji")
    if data.za_sve:
        if any(p.autor_id != user.id for p in poruke):
            raise HTTPException(403, "Za sve možeš da obrišeš samo svoje poruke")
        for p in poruke:
            db.delete(p)
        db.flush()
        osvezi_obavestenja(db, Model, uslov, od, **razgovor)
    else:
        vec = {i for (i,) in skrivene(db, user, vrsta).filter(models.SkrivenaPoruka.poruka_id.in_(ids))}
        db.add_all(models.SkrivenaPoruka(user_id=user.id, vrsta=vrsta, poruka_id=p.id) for p in poruke if p.id not in vec)
    db.commit()
    return {"obrisano": len(poruke)}

def prijavi_poruku(db: Session, user: models.User, vrsta: str, Model, uslov, pid: int, data: schemas.PrijavaPorukeIn) -> dict:
    """Prijava poruke moderatorima: tekst poruke se kopira u prijavu kao dokaz."""
    p = db.query(Model).filter(Model.id == pid, uslov).first()
    if p is None:
        raise HTTPException(404, "Poruka ne postoji")
    if p.autor_id == user.id:
        raise HTTPException(400, "Ne možeš da prijaviš svoju poruku")
    P = models.Prijava
    gde = f"poruka #{p.id} ({vrsta})"
    if db.query(P).filter_by(prijavio_id=user.id, gde=gde).first():
        raise HTTPException(409, "Već si prijavio ovu poruku. Moderatori će pogledati.")
    if db.query(P).filter(P.prijavio_id == user.id, P.created_at > sad() - timedelta(days=1)).count() >= 10:
        raise HTTPException(429, "Poslao si previše prijava danas.")
    db.add(P(prijavio_id=user.id, korisnik_id=p.autor_id, gde=gde, razlog=data.razlog.strip(), dokaz=p.tekst))
    db.commit()
    return {"ok": True}

@app.post("/prijatelji/{id}/poruke/{pid}/prijavi")
def report_poruka_prijatelju(id: int, pid: int, data: schemas.PrijavaPorukeIn, user: models.User = Depends(current_user),
                             db: Session = Depends(get_db)):
    r = prijateljstvo_moje(db, id, user)
    P = models.PorukaPrijatelju
    return prijavi_poruku(db, user, "prijatelj", P, P.prijateljstvo_id == r.id, pid, data)

@app.post("/mentorstva/{id}/poruke/{pid}/prijavi")
def report_poruka_mentorstvo(id: int, pid: int, data: schemas.PrijavaPorukeIn, user: models.User = Depends(current_user),
                             db: Session = Depends(get_db)):
    m = otkljucano_mentorstvo(db, id, user)
    return prijavi_poruku(db, user, "mentorstvo", models.Poruka, models.Poruka.grupa_id == m.id, pid, data)

@app.post("/prijatelji/{id}/poruke/obrisi")
def delete_poruke_prijatelju(id: int, data: schemas.BrisanjePorukaIn, user: models.User = Depends(current_user),
                             db: Session = Depends(get_db)):
    r = prijateljstvo_moje(db, id, user)
    P = models.PorukaPrijatelju
    return obrisi_poruke(db, user, "prijatelj", P, P.prijateljstvo_id == r.id, data,
                         lambda a, za: f"prijatelja {db.get(models.User, a).ime} ({db.get(models.User, a).anon_code})", prijateljstvo_id=r.id)

@app.post("/mentorstva/{id}/poruke/obrisi")
def delete_poruke_mentorstvo(id: int, data: schemas.BrisanjePorukaIn, user: models.User = Depends(current_user),
                             db: Session = Depends(get_db)):
    m = otkljucano_mentorstvo(db, id, user)
    return obrisi_poruke(db, user, "mentorstvo", models.Poruka, models.Poruka.grupa_id == m.id, data, od_mentorstvo(db, m), mentorstvo_id=m.id)

# ---------- razgovor grupe (radionica, kurs): svi članovi, vide se samo šifre ----------
# Mentorstvo ima svoje rute (/mentorstva/{id}/poruke), jer se razgovor otključava tek kad oboje prihvate.
def grupa_za_razgovor(db: Session, id: int, user: models.User) -> models.Grupa:
    g = db.get(models.Grupa, id)
    if not g or g.tip == "mentorstvo" or not any(c.user_id == user.id for c in g.clanstva):
        raise HTTPException(404, "Razgovor ne postoji")
    if g.status in ("otkazana", "uklonjen"):
        raise HTTPException(409, "Grupa je otkazana")
    return g

def ime_u_grupi(g: models.Grupa, autor_id: int, codes: dict[int, str]) -> str:
    return ("Mentor " if autor_id == g.mentor_id else "") + codes.get(autor_id, "bivši član")

@app.get("/grupe/{id}/clanovi", response_model=list[schemas.ClanOut])
def list_clanovi(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Članovi radionice ili kursa, samo šifre; vide ih samo članovi. Mentor prvi."""
    g = grupa_za_razgovor(db, id, user)
    clanovi = [c for c in g.clanstva if not je_banovan(c.user)]
    clanovi.sort(key=lambda c: (c.uloga != "mentor", c.created_at or sad()))
    P = models.Prijateljstvo
    prijatelji = {r.za_id if r.od_id == user.id else r.od_id for r in db.query(P).filter(
        P.status == "prihvaceno", or_(P.od_id == user.id, P.za_id == user.id))}
    return [schemas.ClanOut(code=c.user.anon_code, uloga=c.uloga, ja=c.user_id == user.id,
                            ime=c.user.ime if c.user_id in prijatelji else None) for c in clanovi]

@app.get("/grupe/{id}/poruke", response_model=list[schemas.PorukaOut])
def list_poruke_grupe(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    g = grupa_za_razgovor(db, id, user)
    P = models.Poruka
    q = db.query(P).filter(P.grupa_id == g.id, P.id.notin_(skrivene(db, user, "grupa"))).order_by(P.id.desc()).limit(200).all()
    db.query(models.Obavestenje).filter_by(user_id=user.id, grupa_id=g.id, tip="poruka").delete()
    db.commit()
    codes = {c.user_id: c.user.anon_code for c in g.clanstva}
    return [schemas.PorukaOut(id=p.id, tekst=p.tekst, moja=p.autor_id == user.id, created_at=p.created_at,
                              autor=None if p.autor_id == user.id else ime_u_grupi(g, p.autor_id, codes)) for p in reversed(q)]

@app.post("/grupe/{id}/poruke", response_model=schemas.PorukaOut)
def send_poruka_grupi(id: int, data: schemas.PorukaIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    g = grupa_za_razgovor(db, id, user)
    tekst = data.tekst.strip()
    if not tekst:
        raise HTTPException(400, "Poruka je prazna")
    p = models.Poruka(grupa_id=g.id, autor_id=user.id, tekst=tekst)
    db.add(p)
    od = od_grupa(db, g)
    for c in g.clanstva:
        if c.user_id != user.id:
            obavesti_poruka(db, c.user_id, od(user.id, c.user_id), p, grupa_id=g.id)
    db.commit()
    return schemas.PorukaOut(id=p.id, tekst=p.tekst, moja=True, created_at=p.created_at)

@app.post("/grupe/{id}/poruke/{pid}/prijavi")
def report_poruka_grupe(id: int, pid: int, data: schemas.PrijavaPorukeIn, user: models.User = Depends(current_user),
                        db: Session = Depends(get_db)):
    g = grupa_za_razgovor(db, id, user)
    return prijavi_poruku(db, user, "grupa", models.Poruka, models.Poruka.grupa_id == g.id, pid, data)

@app.post("/grupe/{id}/poruke/obrisi")
def delete_poruke_grupe(id: int, data: schemas.BrisanjePorukaIn, user: models.User = Depends(current_user),
                        db: Session = Depends(get_db)):
    g = grupa_za_razgovor(db, id, user)
    return obrisi_poruke(db, user, "grupa", models.Poruka, models.Poruka.grupa_id == g.id, data, od_grupa(db, g), grupa_id=g.id)

# ---------- moje grupe: svako učenje na jednom mestu ----------
@app.get("/grupe/moje", response_model=list[schemas.MojaGrupa])
def moje_grupe(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Mentorstva, radionice i kursevi u kojima sam, u bilo kojoj ulozi; aktivne prve, pa najnovije."""
    C, G = models.Clanstvo, models.Grupa
    out = []
    for c, g in db.query(C, G).join(G, G.id == C.grupa_id).filter(C.user_id == user.id).all():
        clanova = len(g.clanstva)
        if g.tip == "mentorstvo":
            if g.status == "odbijeno":
                continue
            drugi = g.mentor if c.uloga == "ucenik" else g.ucenik
            termin = next((t.vreme for t in g.termini if t.status == "potvrdjen" and t.vreme > sad()), None)
            out.append(schemas.MojaGrupa(id=g.id, tip=g.tip, uloga=c.uloga, naslov=f"Mentorstvo 1 na 1 — {g.oblast.naziv}",
                                         oblast=g.oblast, status=g.status, clanova=clanova, drugi_code=drugi.anon_code if drugi else None,
                                         vreme=termin, razgovor=g.otkljucano_at is not None, created_at=g.created_at,
                                         ceka_mene=g.status == "ceka" and (g.ucenik_prihvatio_at if c.uloga == "ucenik" else g.mentor_prihvatio_at) is None))
        elif g.status not in ("otkazana", "uklonjen"):
            out.append(schemas.MojaGrupa(id=g.id, tip=g.tip, uloga=c.uloga, naslov=g.naslov, oblast=g.oblast, status=g.status,
                                         clanova=clanova, vreme=getattr(g, "vreme", None), razgovor=clanova > 1, created_at=g.created_at))
    out.sort(key=lambda x: x.created_at, reverse=True)
    out.sort(key=lambda x: (not x.ceka_mene, x.status in ("zavrseno", "odrzana")))   # prvo ono što čeka mene, završene na kraj
    return out

@app.get("/razgovori", response_model=schemas.RazgovoriOut)
def list_razgovori(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Sve što je u komunikacionom centru: prijatelji i otključana mentorstva, najnovije prvo."""
    stavke = []
    P, PP, M = models.Prijateljstvo, models.PorukaPrijatelju, models.Mentorstvo
    for r in db.query(P).filter(P.status == "prihvaceno", or_(P.od_id == user.id, P.za_id == user.id)).all():
        drugi = r.za if r.od_id == user.id else r.od
        if je_banovan(drugi):
            continue
        last = db.query(PP).filter(PP.prijateljstvo_id == r.id, PP.id.notin_(skrivene(db, user, "prijatelj"))).order_by(PP.id.desc()).first()
        stavke.append(schemas.RazgovorOut(
            tip="prijatelj", id=r.id, code=drugi.anon_code, ime=drugi.ime, naslov="Prijatelj",
            poslednja=last.tekst if last else None, vreme=last.created_at if last else r.created_at,
            neprocitano=db.query(PP).filter(PP.prijateljstvo_id == r.id, PP.procitana.is_(False), PP.autor_id != user.id).count()))
    # samo aktivna mentorstva; razgovor završenog ostaje na njegovoj kartici u Signalima
    for m in db.query(M).filter(M.otkljucano_at.isnot(None), M.status == "aktivno",
                                or_(M.ucenik_id == user.id, M.mentor_id == user.id)).all():
        drugi = m.mentor if m.ucenik_id == user.id else m.ucenik
        if je_banovan(drugi):
            continue
        last = db.query(models.Poruka).filter(models.Poruka.grupa_id == m.id, models.Poruka.id.notin_(skrivene(db, user, "mentorstvo"))) \
            .order_by(models.Poruka.id.desc()).first()
        neprocitano = db.query(models.Obavestenje).filter_by(user_id=user.id, mentorstvo_id=m.id, tip="poruka", procitano=False).count()
        stavke.append(schemas.RazgovorOut(
            tip="mentor", id=m.id, code=drugi.anon_code, naslov=m.oblast.naziv, ja_mentor=m.mentor_id == user.id,
            poslednja=last.tekst if last else None, vreme=last.created_at if last else m.otkljucano_at,
            neprocitano=neprocitano))
    # razgovori grupa (radionice, kursevi) u kojima sam i gde ima bar još jedan član
    C, G = models.Clanstvo, models.Grupa
    for g in db.query(G).join(C, C.grupa_id == G.id).filter(C.user_id == user.id, G.tip != "mentorstvo").all():
        if g.status in ("otkazana", "uklonjen") or len(g.clanstva) < 2:
            continue
        last = db.query(models.Poruka).filter(models.Poruka.grupa_id == g.id, models.Poruka.id.notin_(skrivene(db, user, "grupa"))) \
            .order_by(models.Poruka.id.desc()).first()
        stavke.append(schemas.RazgovorOut(
            tip="grupa", id=g.id, code=f"G-{g.id}", naslov=g.naslov, vrsta=g.tip, clanova=len(g.clanstva),
            poslednja=last.tekst if last else None, vreme=last.created_at if last else g.created_at,
            neprocitano=db.query(models.Obavestenje).filter_by(user_id=user.id, grupa_id=g.id, tip="poruka", procitano=False).count()))
    stavke.sort(key=lambda x: x.vreme, reverse=True)
    return schemas.RazgovoriOut(neprocitano=sum(1 for x in stavke if x.neprocitano), stavke=stavke)

