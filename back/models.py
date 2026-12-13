from datetime import datetime
from sqlalchemy import CheckConstraint, ForeignKey, LargeBinary, String, Text, UniqueConstraint, func, select
from sqlalchemy.orm import Mapped, column_property, mapped_column, relationship
from database import Base

class User(Base):
    """Nalog. Lični podaci (ime, email, grad, škola, kontakt) vide se drugoj strani tek
    kad oboje prihvate mentorstvo; javno se vidi samo šifra (anon_code)."""
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(100), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    ime: Mapped[str] = mapped_column(String(100))
    godine: Mapped[int | None]                                         # starost (upisuje se pri registraciji)
    grad: Mapped[str | None] = mapped_column(String(80))
    skola: Mapped[str | None] = mapped_column(String(160))
    kontakt: Mapped[str | None] = mapped_column(String(160))   # telefon, Discord… (privatno)
    anon_code: Mapped[str] = mapped_column(String(12), unique=True)   # npr. M-7F3K
    mod: Mapped[str] = mapped_column(String(20), default="ucenik")    # ucenik | mentor (prekidač u vrhu)
    verifikovan: Mapped[bool] = mapped_column(default=False)          # potvrdio email kodom
    uloga: Mapped[str] = mapped_column(String(20), default="korisnik", server_default="korisnik")  # korisnik | moderator (admin = ADMIN_EMAILS)
    banovan_do: Mapped[datetime | None]                               # zabrana važi do ovog trenutka (9999. = trajno)
    ban_razlog: Mapped[str | None] = mapped_column(String(300))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    vestine: Mapped[list["Vestina"]] = relationship(cascade="all, delete-orphan", order_by="Vestina.id")
    profil: Mapped["VibeProfil | None"] = relationship(cascade="all, delete-orphan")

class Kod(Base):
    """Kod za potvrdu emaila. Čuva se samo heš; jedan aktivan kod po korisniku."""
    __tablename__ = "kodovi"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    kod_hash: Mapped[str] = mapped_column(String(64))
    pokusaji: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    istice: Mapped[datetime]

class Sesija(Base):
    """Token za prijavu. Čuva se samo sha256 heš tokena, ne sam token."""
    __tablename__ = "sesije"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    user: Mapped["User"] = relationship()

class Oblast(Base):
    """Osam oblasti talenata sa početne strane (seed u main.py)."""
    __tablename__ = "oblasti"
    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True)
    naziv: Mapped[str] = mapped_column(String(80))
    opis: Mapped[str] = mapped_column(String(160), default="")
    ikonica: Mapped[str] = mapped_column(String(40), default="")   # ime lucide ikonice

class Vestina(Base):
    """Šta korisnik uči ili predaje i na kom nivou (iz ankete)."""
    __tablename__ = "vestine"
    __table_args__ = (UniqueConstraint("user_id", "oblast_id", "uloga"),
                      CheckConstraint("uloga IN ('zna', 'predaje', 'uci')", name="ck_vestina_uloga"),
                      CheckConstraint("nivo IN ('pocetni', 'srednji', 'napredni')", name="ck_vestina_nivo"),
                      CheckConstraint("verifikacija IN ('nema', 'ceka', 'potvrdjena', 'odbijena')", name="ck_vestina_verifikacija"),
                      # potvrđuje se samo ono što predaješ
                      CheckConstraint("verifikacija = 'nema' OR uloga = 'predaje'", name="ck_vestina_verifikacija_predaje"))
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    oblast_id: Mapped[int] = mapped_column(ForeignKey("oblasti.id"))
    uloga: Mapped[str] = mapped_column(String(20))          # zna (veštine iz ankete) | predaje (mentor) | uci (staro)
    nivo: Mapped[str] = mapped_column(String(20))           # pocetni | srednji | napredni
    teme: Mapped[str] = mapped_column(String(1000), default="")
    verifikacija: Mapped[str] = mapped_column(String(20), default="nema")  # nema | ceka | potvrdjena | odbijena
    dokaz: Mapped[str | None] = mapped_column(String(500))  # link na GitHub, portfolio ili sertifikat ("mini-test" kod starih)
    dokaz_vrsta: Mapped[str | None] = mapped_column(String(20))   # github | portfolio | sertifikat | link
    poeni_dokaz: Mapped[int | None]   # koliko poena je admin dao za odobren dokaz (stari: 50)

    @property
    def nacin(self) -> str | None:
        """Kako je oblast potvrđena, bez samog linka (GitHub i portfolio bi otkrili identitet)."""
        return None if not self.dokaz else "mini-test" if self.dokaz == "mini-test" else self.dokaz_vrsta or "sertifikat"
    oblast: Mapped["Oblast"] = relationship()

class VibeProfil(Base):
    """Skill & Vibe profil: stil učenja, tempo i energija."""
    __tablename__ = "vibe_profili"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    stil: Mapped[str] = mapped_column(String(120))          # stilovi učenja odvojeni zarezom, npr. "prakticni,korak"
    tempo: Mapped[str] = mapped_column(String(20), default="umeren")    # sporo | umeren | brzo
    energija: Mapped[str] = mapped_column(String(20), default="srednja")  # mirna | srednja | visoka
    ciljevi: Mapped[str] = mapped_column(String(500), default="")
    sazetak: Mapped[str] = mapped_column(Text, default="")  # kasnije AI sažetak
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())

class Signal(Base):
    """Učenik opiše gde je zapeo; signal ide na tablu mentora te oblasti."""
    __tablename__ = "signali"
    __table_args__ = (CheckConstraint("status IN ('otvoren', 'preuzet', 'zatvoren', 'otkazan')", name="ck_signal_status"),
                      CheckConstraint("nivo IN ('pocetni', 'srednji', 'napredni')", name="ck_signal_nivo"))
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    oblast_id: Mapped[int] = mapped_column(ForeignKey("oblasti.id"))
    naslov: Mapped[str] = mapped_column(String(160))
    opis: Mapped[str] = mapped_column(Text, default="")
    nivo: Mapped[str] = mapped_column(String(20))
    teme: Mapped[str] = mapped_column(String(255), default="", server_default="")  # oznake koje učenik izabere, odvojene zarezom
    status: Mapped[str] = mapped_column(String(20), default="otvoren")  # otvoren | preuzet | zatvoren | otkazan
    # mentor je od više sličnih signala napravio grupu (radionicu) i pozvao autora; signal ostaje otvoren dok se ne prijavi
    grupa_id: Mapped[int | None] = mapped_column(ForeignKey("grupe.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    autor: Mapped["User"] = relationship()
    oblast: Mapped["Oblast"] = relationship()

class Clanstvo(Base):
    """Ko je u grupi i u kojoj ulozi. Uloga pripada članstvu, ne čoveku: isti nalog je mentor u jednoj grupi,
    a učenik u drugoj. Jedan red po osobi i grupi, pa niko ne može biti i mentor i učenik iste grupe."""
    __tablename__ = "clanstva"
    # tačno jedan mentor po grupi: delimičan jedinstveni indeks ux_clanstvo_jedan_mentor (pravi se u main.py)
    __table_args__ = (CheckConstraint("uloga IN ('mentor', 'ucenik')", name="ck_clanstvo_uloga"),)
    grupa_id: Mapped[int] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    uloga: Mapped[str] = mapped_column(String(10), default="ucenik")   # mentor | ucenik
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    user: Mapped["User"] = relationship()

def _clan(uloga: str):
    """user_id člana sa tom ulogom, kao kolona koja se može čitati i filtrirati (M.mentor_id == x)."""
    return lambda id_: column_property(select(Clanstvo.user_id).where(Clanstvo.grupa_id == id_, Clanstvo.uloga == uloga)
                                       .correlate_except(Clanstvo).scalar_subquery())

class Grupa(Base):
    """Svako učenje je grupa: mentorstvo 1 na 1 (mentor + 1 učenik), radionica (mentor + N), kurs (mentor + upisani).
    Ko je u njoj i u kojoj ulozi piše u clanstva; ovde je samo ono što je zajedničko svim vrstama.
    Posebna polja svake vrste su u njenoj tabeli (mentorstva, radionice, kursevi), sa istim id-jem kao grupa."""
    __tablename__ = "grupe"
    __table_args__ = (CheckConstraint("tip IN ('mentorstvo', 'radionica', 'kurs')", name="ck_grupa_tip"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    tip: Mapped[str] = mapped_column(String(20))
    oblast_id: Mapped[int] = mapped_column(ForeignKey("oblasti.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    oblast: Mapped["Oblast"] = relationship()
    clanstva: Mapped[list["Clanstvo"]] = relationship(cascade="all, delete-orphan", overlaps="ucenici")
    # učenici grupe; dodaje se Clanstvo(user_id=…), uloga je podrazumevano 'ucenik'
    ucenici: Mapped[list["Clanstvo"]] = relationship(
        primaryjoin="and_(Grupa.id == Clanstvo.grupa_id, Clanstvo.uloga == 'ucenik')",
        cascade="all, delete-orphan", overlaps="clanstva")
    mentor: Mapped["User"] = relationship(
        secondary="clanstva", primaryjoin="and_(Grupa.id == Clanstvo.grupa_id, Clanstvo.uloga == 'mentor')",
        secondaryjoin="Clanstvo.user_id == User.id", viewonly=True, uselist=False)
    mentor_id = _clan("mentor")(id)
    termini: Mapped[list["Termin"]] = relationship(cascade="all, delete-orphan", order_by="Termin.vreme")
    __mapper_args__ = {"polymorphic_on": "tip"}

    def __init__(self, mentor_id: int | None = None, ucenik_id: int | None = None, **kw):
        super().__init__(**kw)
        if mentor_id is not None:
            self.clanstva.append(Clanstvo(user_id=mentor_id, uloga="mentor"))
        if ucenik_id is not None:
            self.clanstva.append(Clanstvo(user_id=ucenik_id, uloga="ucenik"))

class Mentorstvo(Grupa):
    """Blind Matching: grupa sa jednim mentorom i jednim učenikom. Kad oboje prihvate, postavlja se otkljucano_at
    i kontakti postaju vidljivi. Jedno otvoreno mentorstvo po paru i oblasti proverava API."""
    __tablename__ = "mentorstva"
    __table_args__ = (CheckConstraint("status IN ('ceka', 'aktivno', 'odbijeno', 'zavrseno')", name="ck_mentorstvo_status"),
                      CheckConstraint("pokrenuo IN ('ucenik', 'mentor')", name="ck_mentorstvo_pokrenuo"),
                      CheckConstraint("otkljucano_at IS NULL OR (ucenik_prihvatio_at IS NOT NULL AND mentor_prihvatio_at IS NOT NULL)",
                                      name="ck_mentorstvo_otkljucano_obostrano"))
    id: Mapped[int] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"), primary_key=True)
    signal_id: Mapped[int | None] = mapped_column(ForeignKey("signali.id", ondelete="SET NULL"))
    pokrenuo: Mapped[str] = mapped_column(String(20))       # ucenik | mentor
    status: Mapped[str] = mapped_column(String(20), default="ceka")  # ceka | aktivno | odbijeno | zavrseno
    skor: Mapped[float | None]                              # match skor 0–1
    ucenik_prihvatio_at: Mapped[datetime | None]
    mentor_prihvatio_at: Mapped[datetime | None]
    otkljucano_at: Mapped[datetime | None]
    ucenik_id = _clan("ucenik")(Grupa.id)
    ucenik: Mapped["User"] = relationship(
        secondary="clanstva", primaryjoin="and_(Mentorstvo.id == Clanstvo.grupa_id, Clanstvo.uloga == 'ucenik')",
        secondaryjoin="Clanstvo.user_id == User.id", viewonly=True, uselist=False)
    __mapper_args__ = {"polymorphic_identity": "mentorstvo"}

class Termin(Base):
    """Termin grupe. U mentorstvu: mentor predloži 1–3, učenik potvrdi jedan; posle časa se označi kao održan (+poeni mentoru)."""
    __tablename__ = "termini"
    id: Mapped[int] = mapped_column(primary_key=True)
    grupa_id: Mapped[int] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"), index=True)
    vreme: Mapped[datetime]
    trajanje_min: Mapped[int] = mapped_column(default=60)
    status: Mapped[str] = mapped_column(String(20), default="predlozen")  # predlozen | potvrdjen | odrzan | otkazan | odbijen
    nacin: Mapped[str] = mapped_column(String(20), default="online", server_default="online")  # online | uzivo
    mesto: Mapped[str] = mapped_column(String(255), default="", server_default="")  # link za poziv ili mesto uživo
    napomena: Mapped[str] = mapped_column(String(500), default="")

class Poruka(Base):
    """Poruka u razgovoru grupe; u mentorstvu se piše tek kad je kontakt otključan."""
    __tablename__ = "poruke"
    id: Mapped[int] = mapped_column(primary_key=True)
    grupa_id: Mapped[int] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"), index=True)
    autor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    tekst: Mapped[str] = mapped_column(String(1000))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

class Radionica(Grupa):
    """Grupna radionica: jedan mentor i 4–6 učenika sličnog nivoa (učenici su u clanstva)."""
    __tablename__ = "radionice"
    __table_args__ = (CheckConstraint("min_ucesnika >= 1 AND max_ucesnika >= min_ucesnika"),)
    id: Mapped[int] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"), primary_key=True)
    naslov: Mapped[str] = mapped_column(String(160))
    opis: Mapped[str] = mapped_column(Text, default="")
    nivo: Mapped[str] = mapped_column(String(20))
    vreme: Mapped[datetime]
    trajanje_min: Mapped[int] = mapped_column(default=90)
    min_ucesnika: Mapped[int] = mapped_column(default=4)
    max_ucesnika: Mapped[int] = mapped_column(default=6)
    link: Mapped[str | None] = mapped_column(String(255))   # vide ga samo mentor i prijavljeni
    uputstvo: Mapped[str] = mapped_column(Text, default="", server_default="")   # kako se pristupa / priprema; isto samo prijavljeni
    status: Mapped[str] = mapped_column(String(20), default="otvorena")  # otvorena | popunjena | odrzana | otkazana
    __mapper_args__ = {"polymorphic_identity": "radionica"}

class Ocena(Base):
    """Ocena koju učenik daje mentoru grupe (posle časa ili održane radionice), jednom po grupi."""
    __tablename__ = "ocene"
    __table_args__ = (UniqueConstraint("ucenik_id", "grupa_id", name="uq_ocena_jednom_po_grupi"),
                      CheckConstraint("zvezdice BETWEEN 1 AND 5"),
                      CheckConstraint("ucenik_id <> mentor_id", name="ck_ocena_ne_sebi"))
    id: Mapped[int] = mapped_column(primary_key=True)
    ucenik_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    grupa_id: Mapped[int] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"), index=True)
    zvezdice: Mapped[int]
    pohvale: Mapped[str] = mapped_column(String(200), default="")   # odvojene zarezom
    komentar: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

class Prijava(Base):
    """Korisnik prijavljuje drugog korisnika (po javnoj šifri) moderatorima."""
    __tablename__ = "prijave"
    id: Mapped[int] = mapped_column(primary_key=True)
    prijavio_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    korisnik_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    gde: Mapped[str] = mapped_column(String(80), default="")        # npr. "signal: C++ i algoritmi"
    razlog: Mapped[str] = mapped_column(String(500))
    dokaz: Mapped[str | None] = mapped_column(Text)               # tekst prijavljene poruke; ostaje i ako je autor obriše
    status: Mapped[str] = mapped_column(String(20), default="otvorena")   # otvorena | resena | odbacena
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    korisnik: Mapped["User"] = relationship(foreign_keys=[korisnik_id])
    prijavio: Mapped["User | None"] = relationship(foreign_keys=[prijavio_id])

class ModAkcija(Base):
    """Dnevnik moderacije. Imena se čuvaju kao tekst, da zapis ostane i kad se nalog obriše."""
    __tablename__ = "mod_dnevnik"
    id: Mapped[int] = mapped_column(primary_key=True)
    moderator: Mapped[str] = mapped_column(String(100))
    akcija: Mapped[str] = mapped_column(String(30))
    korisnik: Mapped[str | None] = mapped_column(String(120))
    opis: Mapped[str] = mapped_column(String(600), default="")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

class Kurs(Grupa):
    """Kurs koji mentor objavi (materijal, serija lekcija, snimci); upisani učenici su u clanstva.
    Kad se objavi, učenici čiji se signali poklapaju (ista oblast i bar jedna ista oznaka) dobijaju obaveštenje."""
    __tablename__ = "kursevi"
    id: Mapped[int] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"), primary_key=True)
    naslov: Mapped[str] = mapped_column(String(160))
    opis: Mapped[str] = mapped_column(Text, default="")
    nivo: Mapped[str] = mapped_column(String(20))
    teme: Mapped[str] = mapped_column(String(255), default="")      # uže teme odvojene zarezom, kao u anketi
    stilovi: Mapped[str] = mapped_column(String(120), default="")   # stilovi učenja odvojeni zarezom
    trajanje: Mapped[str] = mapped_column(String(60), default="")    # slobodan tekst, npr. "6 lekcija · 4 nedelje"
    link: Mapped[str | None] = mapped_column(String(255))            # materijal; vide ga samo mentor i upisani
    vodic: Mapped[str] = mapped_column(Text, default="", server_default="")   # pisani vodič "Kako se to radi"
    status: Mapped[str] = mapped_column(String(20), default="aktivan")  # aktivan | uklonjen
    fajlovi: Mapped[list["KursFajl"]] = relationship(cascade="all, delete-orphan", order_by="KursFajl.id")
    __mapper_args__ = {"polymorphic_identity": "kurs"}

class KursFajl(Base):
    """PDF ili PPTX prilog kursa. Čuva se u bazi (Render disk se briše pri svakom deployu)."""
    __tablename__ = "kurs_fajlovi"
    id: Mapped[int] = mapped_column(primary_key=True)
    kurs_id: Mapped[int] = mapped_column(ForeignKey("kursevi.id", ondelete="CASCADE"), index=True)
    naziv: Mapped[str] = mapped_column(String(160))
    tip: Mapped[str] = mapped_column(String(10))          # pdf | pptx
    velicina: Mapped[int]
    sadrzaj: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)   # ne učitava se uz listu kurseva
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

class Obavestenje(Base):
    """Obaveštenje u zvoncetu: novi kurs za tvoju anketu, zahtev za mentorstvo, termin, nova poruka."""
    __tablename__ = "obavestenja"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    tip: Mapped[str] = mapped_column(String(20), default="kurs")   # kurs | mentorstvo | termin | poruka | prijatelj
    tekst: Mapped[str] = mapped_column(String(300))
    kurs_id: Mapped[int | None] = mapped_column(ForeignKey("kursevi.id", ondelete="CASCADE"))
    mentorstvo_id: Mapped[int | None] = mapped_column(ForeignKey("mentorstva.id", ondelete="CASCADE"))
    prijateljstvo_id: Mapped[int | None] = mapped_column(ForeignKey("prijateljstva.id", ondelete="CASCADE"))
    grupa_id: Mapped[int | None] = mapped_column(ForeignKey("grupe.id", ondelete="CASCADE"))   # poziv u radionicu
    procitano: Mapped[bool] = mapped_column(default=False)
    poruka_od: Mapped[int | None]   # prva nepročitana poruka razgovora (da se obaveštenje osveži kad se poruka obriše)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    kurs: Mapped["Kurs | None"] = relationship(foreign_keys=[kurs_id])

class Prijateljstvo(Base):
    """Veza između dva učenika: zahtev čeka, pa prihvaćeno. Vide se samo šifre, nikad imena."""
    __tablename__ = "prijateljstva"
    # jedna veza po paru bez obzira na smer: jedinstveni indeks na (manji id, veći id), pravi se u main.py
    __table_args__ = (CheckConstraint("od_id <> za_id", name="ck_prijateljstvo_ne_sam_sebi"),
                      CheckConstraint("status IN ('ceka', 'prihvaceno')", name="ck_prijateljstvo_status"))
    id: Mapped[int] = mapped_column(primary_key=True)
    od_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    za_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(10), default="ceka")   # ceka | prihvaceno
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    od: Mapped["User"] = relationship(foreign_keys=[od_id])
    za: Mapped["User"] = relationship(foreign_keys=[za_id])

class PorukaPrijatelju(Base):
    """Poruka između prijatelja (vršnjački chat)."""
    __tablename__ = "poruke_prijatelju"
    id: Mapped[int] = mapped_column(primary_key=True)
    prijateljstvo_id: Mapped[int] = mapped_column(ForeignKey("prijateljstva.id", ondelete="CASCADE"), index=True)
    autor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    tekst: Mapped[str] = mapped_column(String(1000))
    procitana: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

class SkrivenaPoruka(Base):
    """Poruka obrisana samo za jednog korisnika ("obriši za mene"); drugi je i dalje vidi."""
    __tablename__ = "skrivene_poruke"
    __table_args__ = (UniqueConstraint("user_id", "vrsta", "poruka_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    vrsta: Mapped[str] = mapped_column(String(12))   # mentorstvo | prijatelj (iz koje tabele je poruka)
    poruka_id: Mapped[int]


class ArhivaSignala(Base):
    """Rešen signal u anonimnoj bazi znanja: problem učenika i kako je mentor pomogao. Samo šifre, nikad imena."""
    __tablename__ = "arhiva_signala"
    id: Mapped[int] = mapped_column(primary_key=True)
    oblast_id: Mapped[int] = mapped_column(ForeignKey("oblasti.id"))
    teme: Mapped[str] = mapped_column(String(255), default="")
    problem: Mapped[str] = mapped_column(Text)
    resenje: Mapped[str] = mapped_column(Text)
    # jedno mentorstvo → najviše jedan upis; NULL za primere iz demo baze
    mentorstvo_id: Mapped[int | None] = mapped_column(ForeignKey("mentorstva.id", ondelete="SET NULL"), unique=True)
    ucenik_code: Mapped[str | None] = mapped_column(String(12))
    mentor_code: Mapped[str | None] = mapped_column(String(12))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    oblast: Mapped["Oblast"] = relationship()
