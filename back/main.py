import hashlib, hmac, os, secrets
from datetime import datetime, timedelta, timezone
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import or_, text
from sqlalchemy.exc import DataError
from sqlalchemy.orm import Session
from database import Base, engine, get_db, SessionLocal
import models, schemas

# Osam oblasti talenata — isto kao na front/index.html
OBLASTI = [
    ("programiranje", "Programiranje", "Web, Python, algoritmi", "code"),
    ("matematika", "Matematika", "Analiza, algebra, takmičenja", "calculator"),
    ("prirodne-nauke", "Prirodne nauke", "Fizika, hemija, biologija", "atom"),
    ("jezici", "Jezici", "Engleski, nemački, španski", "languages"),
    ("dizajn", "Dizajn", "Figma, UI/UX, grafika", "pen-tool"),
    ("umetnost", "Umetnost", "Crtanje, slikanje, foto", "palette"),
    ("muzika", "Muzika", "Gitara, klavir, produkcija", "music"),
    ("sport", "Sport", "Trening, ishrana, taktika", "dumbbell"),
]

SESIJA_TRAJE = timedelta(days=30)   # posle toga se mora ponovo prijaviti
sad = lambda: datetime.now(timezone.utc).replace(tzinfo=None)   # UTC, kao u bazi

Base.metadata.create_all(engine)
with engine.begin() as conn:
    # sesije starije od 30 dana ne važe — počisti ih
    conn.execute(text("DELETE FROM sesije WHERE created_at < :g"), {"g": sad() - SESIJA_TRAJE})

def seed():
    with SessionLocal() as db:
        postoje = {o.slug for o in db.query(models.Oblast)}
        for slug, naziv, opis, ikonica in OBLASTI:
            if slug not in postoje:
                db.add(models.Oblast(slug=slug, naziv=naziv, opis=opis, ikonica=ikonica))
        db.commit()

seed()

# /docs i /openapi.json samo lokalno (DEV=1), ne na sajtu
app = FastAPI(title="Mentorstvo 2.0",
              **({} if os.getenv("DEV") == "1" else {"docs_url": None, "redoc_url": None, "openapi_url": None}))

# CORS: API sme da zove samo naš sajt (+ localhost za razvoj). Lista domena iz .env.
CORS_ORIGINS = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]

# Vrednost koju baza ne prima (npr. ID veći od najvećeg celog broja) je greška u zahtevu, ne na serveru.
@app.exception_handler(DataError)
def neispravan_podatak(request: Request, e: DataError):
    return JSONResponse({"detail": "Neispravan podatak u zahtevu"}, status_code=400)

app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                   allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$",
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
    return schemas.TokenOut(token=token, korisnik=schemas.Ja.model_validate(user))

bearer = HTTPBearer(auto_error=False)

def najdi_sesiju(cred, db) -> models.Sesija | None:
    if cred is None:
        return None
    sesija = db.get(models.Sesija, token_hash(cred.credentials))
    if sesija is not None and sesija.created_at < sad() - SESIJA_TRAJE:
        db.delete(sesija); db.commit(); sesija = None
    return sesija

def current_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer),
                 db: Session = Depends(get_db)) -> models.User:
    """Zavisnost za sve rute koje traže prijavu: korisnik se uzima iz tokena, ne iz tela zahteva."""
    if cred is None:
        raise HTTPException(401, "Potrebna je prijava")
    sesija = najdi_sesiju(cred, db)
    if sesija is None:
        raise HTTPException(401, "Sesija je istekla, prijavi se ponovo")
    return sesija.user

def optional_user(cred: HTTPAuthorizationCredentials | None = Depends(bearer),
                  db: Session = Depends(get_db)) -> models.User | None:
    """Za javne rute koje prijavljenom korisniku prikazuju nešto više (skor, link radionice)."""
    sesija = najdi_sesiju(cred, db)
    return sesija.user if sesija else None

# ---------- pomoćne ----------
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
        s += 0.15 if ucenik.profil.stil == mentor.profil.stil else 0
        s += 0.1 if ucenik.profil.tempo == mentor.profil.tempo else 0
        s += 0.05 if ucenik.profil.energija == mentor.profil.energija else 0
    s += 0.05 if m.verifikacija == "potvrdjena" else 0
    return round(min(s, 1.0), 2)

# ---------- nalog ----------
@app.post("/auth/registracija", response_model=schemas.TokenOut)
def register(data: schemas.UserCreate, db: Session = Depends(get_db)):
    if db.query(models.User).filter_by(email=data.email).first():
        raise HTTPException(409, "Nalog sa ovim emailom već postoji")
    user = models.User(**data.model_dump(exclude={"password"}),
                       password_hash=hash_password(data.password), anon_code=nova_sifra(db))
    db.add(user)
    db.commit()
    return new_session(db, user)

@app.post("/auth/prijava", response_model=schemas.TokenOut)
def login(data: schemas.Login, db: Session = Depends(get_db)):
    user = db.query(models.User).filter_by(email=data.email.strip().lower()).first()
    ok = check_password(data.password, user.password_hash if user else LAZNI_HES)
    if not user or not ok:
        raise HTTPException(401, "Pogrešan email ili lozinka")
    return new_session(db, user)

@app.post("/auth/odjava")
def logout(cred: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)):
    if cred:
        db.query(models.Sesija).filter_by(token_hash=token_hash(cred.credentials)).delete()
        db.commit()
    return {"ok": True}

@app.get("/auth/ja", response_model=schemas.Ja)
def me(user: models.User = Depends(current_user)):
    return user

@app.patch("/auth/ja", response_model=schemas.Ja)
def update_me(data: schemas.JaUpdate, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    for k, v in data.model_dump(exclude_unset=True).items():
        setattr(user, k, v)
    db.commit()
    return user

@app.put("/auth/ja/mod", response_model=schemas.Ja)
def set_mode(data: schemas.ModIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    user.mod = data.mod
    db.commit()
    return user

@app.delete("/auth/ja")
def delete_me(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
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
    uci = [v.oblast for v in data.vestine if v.uloga == "uci"]
    predaje_ = [v.oblast for v in data.vestine if v.uloga == "predaje"]
    delovi = ([f"Uči: {', '.join(uci)}"] if uci else []) + ([f"Predaje: {', '.join(predaje_)}"] if predaje_ else [])
    p = data.profil
    delovi.append(f"Stil: {p.stil}, tempo: {p.tempo}, energija: {p.energija}")
    return ". ".join(delovi) + "."

@app.put("/anketa", response_model=schemas.Ja)
def save_anketa(data: schemas.AnketaIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Anketa zamenjuje veštine i profil. Verifikacija postojećih veština se čuva."""
    stara = {(v.oblast_id, v.uloga): (v.verifikacija, v.dokaz) for v in user.vestine}
    user.vestine.clear()
    db.flush()
    for v in data.vestine:
        o = oblast_po_slugu(db, v.oblast)
        verifikacija, dokaz = stara.get((o.id, v.uloga), ("nema", None))
        user.vestine.append(models.Vestina(oblast_id=o.id, uloga=v.uloga, nivo=v.nivo, teme=v.teme,
                                           verifikacija=verifikacija, dokaz=dokaz))
    if user.profil is None:
        user.profil = models.VibeProfil(stil=data.profil.stil)
    for k, v in data.profil.model_dump().items():
        setattr(user.profil, k, v)
    user.profil.sazetak = sazetak(data)
    db.commit()
    db.refresh(user)
    return user

@app.post("/anketa/verifikacija", response_model=schemas.Ja)
def request_verification(data: schemas.VerifikacijaIn, user: models.User = Depends(current_user),
                         db: Session = Depends(get_db)):
    v = predaje(user, oblast_po_slugu(db, data.oblast).id)
    if not v:
        raise HTTPException(400, "Prvo u anketi dodaj ovu oblast kao 'predaje'")
    v.verifikacija, v.dokaz = "ceka", data.dokaz
    db.commit()
    return user

# ---------- mentori (Istraži) ----------
@app.get("/mentori", response_model=list[schemas.MentorKartica])
def list_mentori(oblast: str | None = None, nivo: schemas.Nivo | None = None,
                 stil: schemas.Stil | None = None, samo_verifikovani: bool = False,
                 user: models.User | None = Depends(optional_user), db: Session = Depends(get_db)):
    """Anonimni mentori. Prijavljenom korisniku sa izabranom oblašću sortira po skoru."""
    V = models.Vestina
    q = db.query(models.User).join(V, V.user_id == models.User.id).filter(V.uloga == "predaje")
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
    for m in q.distinct().all():
        k = schemas.MentorKartica.model_validate(m)
        if user and o:
            k.skor = skor(user, m, o.id)
        kartice.append(k)
    kartice.sort(key=lambda k: k.skor or 0, reverse=True)
    return kartice

# ---------- signali ----------
def signal_out(s: models.Signal) -> schemas.SignalOut:
    return schemas.SignalOut(id=s.id, oblast=s.oblast, naslov=s.naslov, opis=s.opis, nivo=s.nivo,
                             status=s.status, created_at=s.created_at, autor_code=s.autor.anon_code)

@app.post("/signali", response_model=schemas.SignalOut)
def create_signal(data: schemas.SignalIn, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    o = oblast_po_slugu(db, data.oblast)
    s = models.Signal(user_id=user.id, oblast_id=o.id, naslov=data.naslov, opis=data.opis, nivo=data.nivo)
    db.add(s)
    db.commit()
    return signal_out(s)

@app.get("/signali/moji", response_model=list[schemas.SignalOut])
def my_signals(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    q = db.query(models.Signal).filter_by(user_id=user.id).order_by(models.Signal.created_at.desc())
    return [signal_out(s) for s in q]

@app.get("/signali/tabla", response_model=list[schemas.SignalOut])
def signal_board(user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    """Tabla mentora: otvoreni signali u oblastima koje korisnik predaje."""
    oblasti = [v.oblast_id for v in user.vestine if v.uloga == "predaje"]
    S = models.Signal
    q = db.query(S).filter(S.status == "otvoren", S.oblast_id.in_(oblasti), S.user_id != user.id) \
          .order_by(S.created_at.desc())
    return [signal_out(s) for s in q] if oblasti else []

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
    if not predaje(user, s.oblast_id):
        raise HTTPException(403, "Ne predaješ ovu oblast")
    m = models.Mentorstvo(ucenik_id=s.user_id, mentor_id=user.id, oblast_id=s.oblast_id, signal_id=s.id,
                          pokrenuo="mentor", skor=skor(s.autor, user, s.oblast_id), mentor_prihvatio_at=sad())
    s.status = "preuzet"
    db.add(m)
    db.commit()
    return mentorstvo_out(m, user)

# ---------- mentorstva (obostrano prihvatanje → otključavanje kontakta) ----------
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
        signal_id=m.signal_id, termini=m.termini if otkljucano else [], created_at=m.created_at)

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
    if not mentor or mentor.id == user.id:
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
        m.mentor_prihvatio_at = m.mentor_prihvatio_at or sad()
    if m.ucenik_prihvatio_at and m.mentor_prihvatio_at:
        m.status, m.otkljucano_at = "aktivno", sad()   # oboje prihvatili → identitet se otkriva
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
def end_mentorstvo(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    if m.status != "aktivno":
        raise HTTPException(409, "Mentorstvo nije aktivno")
    m.status = "zavrseno"
    db.commit()
    return mentorstvo_out(m, user)

@app.post("/mentorstva/{id}/termini", response_model=schemas.TerminOut)
def propose_termin(id: int, data: schemas.TerminIn, user: models.User = Depends(current_user),
                   db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    if m.status != "aktivno":
        raise HTTPException(409, "Termin se dogovara tek posle otključavanja")
    t = models.Termin(mentorstvo_id=m.id, vreme=u_utc(data.vreme), trajanje_min=data.trajanje_min,
                      napomena=data.napomena)
    db.add(t)
    db.commit()
    return t

@app.post("/mentorstva/{id}/termini/{termin_id}/potvrdi", response_model=schemas.TerminOut)
def confirm_termin(id: int, termin_id: int, user: models.User = Depends(current_user),
                   db: Session = Depends(get_db)):
    m = moje_mentorstvo(db, id, user)
    t = db.get(models.Termin, termin_id)
    if not t or t.mentorstvo_id != m.id:
        raise HTTPException(404, "Termin ne postoji")
    t.status = "potvrdjen"
    db.commit()
    return t

# ---------- radionice ----------
def radionica_out(r: models.Radionica, ja: models.User | None) -> schemas.RadionicaOut:
    prijavljen = ja is not None and any(u.user_id == ja.id for u in r.ucesnici)
    vidi_link = prijavljen or (ja is not None and r.mentor_id == ja.id)
    return schemas.RadionicaOut(
        id=r.id, oblast=r.oblast, naslov=r.naslov, opis=r.opis, nivo=r.nivo, vreme=r.vreme,
        trajanje_min=r.trajanje_min, min_ucesnika=r.min_ucesnika, max_ucesnika=r.max_ucesnika,
        broj_ucesnika=len(r.ucesnici), status=r.status, mentor_code=r.mentor.anon_code,
        prijavljen=prijavljen, link=r.link if vidi_link else None)

@app.get("/radionice", response_model=list[schemas.RadionicaOut])
def list_radionice(oblast: str | None = None, nivo: schemas.Nivo | None = None,
                   user: models.User | None = Depends(optional_user), db: Session = Depends(get_db)):
    R = models.Radionica
    q = db.query(R).filter(R.status.in_(["otvorena", "popunjena"]))
    if oblast:
        q = q.filter(R.oblast_id == oblast_po_slugu(db, oblast).id)
    if nivo:
        q = q.filter(R.nivo == nivo)
    return [radionica_out(r, user) for r in q.order_by(R.vreme)]

@app.post("/radionice", response_model=schemas.RadionicaOut)
def create_radionica(data: schemas.RadionicaIn, user: models.User = Depends(current_user),
                     db: Session = Depends(get_db)):
    o = oblast_po_slugu(db, data.oblast)
    if not predaje(user, o.id):
        raise HTTPException(403, "Radionicu može da vodi samo mentor te oblasti")
    if data.max_ucesnika < data.min_ucesnika:
        raise HTTPException(422, "max_ucesnika mora biti bar koliko min_ucesnika")
    r = models.Radionica(mentor_id=user.id, oblast_id=o.id,
                         **data.model_dump(exclude={"oblast", "vreme"}), vreme=u_utc(data.vreme))
    db.add(r)
    db.commit()
    return radionica_out(r, user)

@app.post("/radionice/{id}/prijava", response_model=schemas.RadionicaOut)
def join_radionica(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    if r.mentor_id == user.id:
        raise HTTPException(400, "Ti vodiš ovu radionicu")
    if any(u.user_id == user.id for u in r.ucesnici):
        return radionica_out(r, user)
    if r.status != "otvorena" or len(r.ucesnici) >= r.max_ucesnika:
        raise HTTPException(409, "Radionica je popunjena ili zatvorena")
    r.ucesnici.append(models.Ucesnik(user_id=user.id))
    if len(r.ucesnici) >= r.max_ucesnika:
        r.status = "popunjena"
    db.commit()
    return radionica_out(r, user)

@app.delete("/radionice/{id}/prijava", response_model=schemas.RadionicaOut)
def leave_radionica(id: int, user: models.User = Depends(current_user), db: Session = Depends(get_db)):
    r = get_or_404(db, models.Radionica, id)
    u = next((u for u in r.ucesnici if u.user_id == user.id), None)
    if u:
        r.ucesnici.remove(u)
        if r.status == "popunjena":
            r.status = "otvorena"
        db.commit()
    return radionica_out(r, user)
