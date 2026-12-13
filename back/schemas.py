from datetime import datetime, timezone
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, field_validator

# Vremena iz baze su u UTC-u bez oznake zone; u JSON idu sa +00:00, pa ih browser tačno prevede.
Vreme = Annotated[datetime, PlainSerializer(
    lambda d: (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).isoformat(), return_type=str)]

Nivo = Literal["pocetni", "srednji", "napredni"]
Uloga = Literal["zna", "predaje", "uci"]   # zna = veštine iz ankete; uci = stari zapisi
Mod = Literal["ucenik", "mentor"]
Stil = Literal["prakticni", "korak", "brz", "struktura", "vizuelni", "grupa"]   # isto kao STYLES u front/js/data.js
Tempo = Literal["sporo", "umeren", "brzo"]
Energija = Literal["mirna", "srednja", "visoka"]

class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)

# ---------- nalog i prijava ----------
class UserCreate(BaseModel):
    email: str = Field(max_length=100, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=200)
    ime: str = Field(min_length=2, max_length=100)
    godine: int = Field(ge=10, le=99)
    grad: str | None = Field(None, max_length=80)
    skola: str | None = Field(None, max_length=160)
    kontakt: str | None = Field(None, max_length=160)

    @field_validator("email")
    @classmethod
    def mala_slova(cls, v: str) -> str:
        return v.strip().lower()

class Login(BaseModel):
    email: str = Field(max_length=100)
    password: str = Field(max_length=200)

class EmailIn(BaseModel):
    email: str = Field(max_length=100)

class NovaLozinka(BaseModel):
    email: str = Field(max_length=100)
    kod: str = Field(pattern=r"^\s*\d{6}\s*$")
    password: str = Field(min_length=8, max_length=200)

class Potvrda(BaseModel):
    email: str = Field(max_length=100)
    kod: str = Field(pattern=r"^\s*\d{6}\s*$")

class KodPoslat(BaseModel):
    """Kod je poslat na email; token stiže tek posle /auth/potvrdi."""
    email: str
    kod_poslat: bool = True

class Kontakt(Out):
    """Lični podaci — vraćaju se samo meni i drugoj strani otključanog mentorstva."""
    ime: str
    email: str
    godine: int | None = None
    grad: str | None
    skola: str | None
    kontakt: str | None

class OblastOut(Out):
    id: int
    slug: str
    naziv: str
    opis: str
    ikonica: str

class VestinaOut(Out):
    oblast: OblastOut
    uloga: str
    nivo: str
    teme: str
    verifikacija: str
    nacin: str | None = None      # github | portfolio | sertifikat | link | mini-test (stari)

class ProfilOut(Out):
    stil: str
    tempo: str
    energija: str
    ciljevi: str
    sazetak: str

class PoenStavka(BaseModel):
    tekst: str
    poeni: int

class Statistika(BaseModel):
    """Poeni (od rada) i ocene (od učenika) su odvojeni: ocena ne menja poene."""
    poeni: int
    nivo: str
    prosek: float | None          # None dok nema bar MIN_OCENA ocena
    broj_ocena: int
    istorija: list[PoenStavka] = []
    nov: bool = False             # bez dokaza i dobrih ocena: najviše `limit` učenika istovremeno
    dokazan_ocenama: bool = False # 3+ ocene sa prosekom 4+
    limit: int = 2

class Ja(Kontakt):
    id: int
    anon_code: str
    mod: str
    uloga: str = "korisnik"          # korisnik | moderator | admin
    vestine: list[VestinaOut]
    profil: ProfilOut | None
    statistika: Statistika | None = None

class TokenOut(BaseModel):
    token: str
    korisnik: Ja

class JaUpdate(BaseModel):
    ime: str | None = Field(None, min_length=2, max_length=100)
    godine: int | None = Field(None, ge=10, le=99)
    grad: str | None = Field(None, max_length=80)
    skola: str | None = Field(None, max_length=160)
    kontakt: str | None = Field(None, max_length=160)

class ModIn(BaseModel):
    mod: Mod

# ---------- anketa (tri pitanja: oblasti, nivo, stil) ----------
class VestinaIn(BaseModel):
    oblast: str = Field(description="slug oblasti, npr. 'programiranje'")
    uloga: Uloga
    nivo: Nivo
    teme: str = Field("", max_length=1000)

class ProfilIn(BaseModel):
    stilovi: list[Stil] = Field(min_length=1, max_length=6)
    tempo: Tempo = "umeren"
    energija: Energija = "srednja"
    ciljevi: str = Field("", max_length=500)

class AnketaIn(BaseModel):
    vestine: list[VestinaIn] = Field(max_length=16)   # prazno = učenik počinje od nule
    profil: ProfilIn

class VerifikacijaIn(BaseModel):
    oblast: str
    vrsta: Literal["github", "portfolio", "sertifikat", "link"] = "link"
    dokaz: str = Field(min_length=8, max_length=500, pattern=r"^https?://")

class VerifikacijaAdminOut(BaseModel):
    id: int                       # id veštine
    oblast: OblastOut
    dokaz: str
    vrsta: str
    anon_code: str
    ime: str

class OdlukaIn(BaseModel):
    potvrdi: bool
    poeni: int = Field(50, ge=0, le=500)   # koliko poena donosi odobren dokaz

# ---------- anonimni prikaz ----------
class AnonOut(Out):
    """Javno: samo šifra, veštine i stil — bez imena, škole i grada."""
    anon_code: str
    vestine: list[VestinaOut]
    profil: ProfilOut | None

class MentorKartica(AnonOut):
    skor: float | None = None
    statistika: Statistika | None = None

# ---------- ocene ----------
class OcenaIn(BaseModel):
    zvezdice: int = Field(ge=1, le=5)
    pohvale: list[str] = Field([], max_length=4)
    komentar: str = Field("", max_length=500)

    @field_validator("pohvale")
    @classmethod
    def kratke(cls, v: list[str]) -> list[str]:
        if any(len(p) > 40 or "," in p for p in v):
            raise ValueError("Pohvala je preduga ili sadrži zarez")
        return v

# ---------- signali ----------
class SignalIn(BaseModel):
    oblast: str
    teme: list[str] = Field(default_factory=list, max_length=10)   # oznake: po njima signal stiže pravom mentoru
    naslov: str = Field("", max_length=160)                         # prazno → server složi od oznaka ili teksta
    opis: str = Field("", max_length=5000)
    nivo: Nivo

    @field_validator("teme")
    @classmethod
    def ciste_teme(cls, v: list[str]) -> list[str]:
        return list(dict.fromkeys(t.strip().replace(",", " ")[:60] for t in v if t.strip()))

class SignalOut(BaseModel):
    id: int
    oblast: OblastOut
    naslov: str
    opis: str
    nivo: str
    status: str
    created_at: Vreme
    teme: list[str] = []
    autor_code: str
    autor_vestine: list[str] = []   # šta učenik već zna po anketi (uže teme, ili oblast ako tema nema) — bez imena
    iste_teme: list[str] = []       # samo na tabli mentora: oznake signala koje mentor zna (mala slova)
    grupa_id: int | None = None     # pozvan u radionicu (grupu) ovog id-ja

# ---------- mentorstva ----------
class MentorstvoIn(BaseModel):
    mentor_code: str = Field(max_length=12)
    oblast: str

class TerminIn(BaseModel):
    vreme: datetime
    trajanje_min: int = Field(60, ge=15, le=240)
    nacin: Literal["online", "uzivo"] = "online"
    mesto: str = Field("", max_length=255)
    napomena: str = Field("", max_length=500)

class TerminiIn(BaseModel):
    termini: list[TerminIn] = Field(min_length=1, max_length=3)

class OdbijTermineIn(BaseModel):
    poruka: str = Field("", max_length=1000)

class TerminOut(Out):
    id: int
    vreme: Vreme
    trajanje_min: int
    status: str
    nacin: str
    mesto: str
    napomena: str

class PorukaIn(BaseModel):
    tekst: str = Field(min_length=1, max_length=1000)

class PorukaOut(BaseModel):
    id: int
    tekst: str
    moja: bool
    created_at: Vreme
    autor: str | None = None          # u grupi: ko je napisao ("Mentor M-7F3K" ili "M-2LWZ"); u razgovoru dvoje nije potrebno

class MentorstvoOut(BaseModel):
    id: int
    oblast: OblastOut
    status: str
    pokrenuo: str
    moja_uloga: str                  # ucenik | mentor
    skor: float | None
    ucenik_prihvatio: bool
    mentor_prihvatio: bool
    otkljucano: bool
    druga_strana_code: str
    druga_strana: Kontakt | None     # samo kad je otključano
    signal_id: int | None
    termini: list[TerminOut]
    broj_poruka: int = 0             # nepročitane poruke druge strane (0 kad otvoriš razgovor)
    ocenjeno: bool = False           # učenik je već ocenio ovo mentorstvo
    created_at: Vreme

# ---------- radionice ----------
class RadionicaIn(BaseModel):
    oblast: str
    naslov: str = Field(min_length=3, max_length=160)
    opis: str = Field("", max_length=5000)
    nivo: Nivo
    vreme: datetime
    trajanje_min: int = Field(90, ge=30, le=300)
    min_ucesnika: int = Field(1, ge=1, le=50)
    max_ucesnika: int = Field(10, ge=1, le=50)
    link: str | None = Field(None, max_length=255)
    uputstvo: str = Field("", max_length=2000)
    signali: list[int] = Field([], max_length=50)   # pri pravljenju: signali čiji autori se pozivaju u radionicu

class RadionicaOut(BaseModel):
    id: int
    oblast: OblastOut
    naslov: str
    opis: str
    nivo: str
    vreme: Vreme
    trajanje_min: int
    min_ucesnika: int
    max_ucesnika: int
    broj_ucesnika: int
    status: str
    mentor_code: str
    prijavljen: bool
    moja: bool = False               # ja vodim ovu radionicu
    ocenjeno: bool = False           # ja sam već ocenio ovu radionicu
    za_moj_signal: bool = False      # mentor me je pozvao u ovu radionicu zbog mog signala
    link: str | None                 # samo mentoru i prijavljenima
    uputstvo: str | None = None      # isto

# ---------- moderacija ----------
Uloga = Literal["korisnik", "moderator", "admin"]

class PrijavaIn(BaseModel):
    anon_code: str = Field(max_length=12)
    gde: str = Field("", max_length=80)
    razlog: str = Field(min_length=3, max_length=500)

class KorisnikAdmin(BaseModel):
    id: int
    ime: str
    email: str
    anon_code: str
    uloga: str
    godine: int | None
    verifikovan: bool
    created_at: Vreme
    banovan: bool
    banovan_do: Vreme | None
    ban_razlog: str | None
    broj_prijava: int = 0
    poeni: int = 0

class PrijavaOut(BaseModel):
    id: int
    korisnik: KorisnikAdmin
    prijavio_code: str | None
    gde: str
    razlog: str
    dokaz: str | None = None              # tekst prijavljene poruke
    status: str
    created_at: Vreme

class BanIn(BaseModel):
    dana: int | None = Field(None, ge=1, le=3650)   # None = trajno
    razlog: str = Field(min_length=3, max_length=300)

class UlogaIn(BaseModel):
    uloga: Literal["korisnik", "moderator"]

class ModAkcijaOut(Out):
    id: int
    moderator: str
    akcija: str
    korisnik: str | None
    opis: str
    created_at: Vreme

class AdminStatistika(BaseModel):
    korisnika: int
    mentora: int
    banovanih: int
    otvorenih_prijava: int
    sertifikata_na_proveri: int
    otvorenih_signala: int
    aktivnih_mentorstava: int
    radionica: int
    ocena: int

# ---------- kursevi i obaveštenja ----------
class KursIn(BaseModel):
    oblast: str
    naslov: str = Field(min_length=3, max_length=160)
    opis: str = Field("", max_length=5000)
    nivo: Nivo
    teme: list[str] = Field(default_factory=list, max_length=10)
    stilovi: list[Stil] = Field(default_factory=list, max_length=6)
    trajanje: str = Field("", max_length=60)
    link: str | None = Field(None, max_length=255)
    vodic: str = Field("", max_length=20000)

    @field_validator("teme")
    @classmethod
    def ciste_teme(cls, v: list[str]) -> list[str]:
        teme = [t.strip().replace(",", " ")[:60] for t in v if t.strip()]
        return list(dict.fromkeys(teme))

class KursFajlOut(Out):
    id: int
    naziv: str
    tip: str
    velicina: int

class KursOut(BaseModel):
    id: int
    oblast: OblastOut
    naslov: str
    opis: str
    nivo: str
    teme: list[str]
    stilovi: list[str]
    trajanje: str
    created_at: Vreme
    mentor_code: str
    broj_upisanih: int
    upisan: bool = False
    moj: bool = False                       # ja sam objavio ovaj kurs
    vodic: str = ""
    fajlovi: list[KursFajlOut] = []
    mentor_poeni: int = 0
    mentor_nivo: str = ""
    potvrdjen: bool = False                 # mentor ima potvrđenu ovu oblast
    za_tebe: list[str] = []                 # zašto se poklapa sa mojom anketom (prazno = ne poklapa se)
    link: str | None = None                 # samo mentoru i upisanima

class KursObjavljen(KursOut):
    obavesteno: int = 0                     # koliko učenika je dobilo obaveštenje

class ObavestenjeOut(Out):
    id: int
    tip: str
    tekst: str
    kurs_id: int | None
    mentorstvo_id: int | None = None
    prijateljstvo_id: int | None = None
    grupa_id: int | None = None
    procitano: bool
    created_at: Vreme

class ObavestenjaOut(BaseModel):
    neprocitano: int
    stavke: list[ObavestenjeOut]

# ---------- javni profil mentora i brojevi za početnu ----------
class MentorProfil(MentorKartica):
    broj_casova: int                       # održani časovi 1 na 1
    pohvale: dict[str, int]                # pohvala → koliko puta (tek od MIN_OCENA ocena)
    komentari: list[str]                   # tekst komentara bez imena (tek od MIN_OCENA ocena)
    kursevi: list[KursOut]
    radionice: list[RadionicaOut]          # predstojeće

class JavnaStatistika(BaseModel):
    mentora: int
    kurseva: int
    casova: int                            # održani časovi 1 na 1 i radionice
    radionica: int
    signala: int = 0   # otvoreni signali učenika

# ---------- prijatelji i razgovori ----------
class PrijateljIn(BaseModel):
    code: str = Field(min_length=3, max_length=12)     # šifra drugog učenika, npr. M-7F3K

class PorukaPrijateljuIn(BaseModel):
    tekst: str = Field(min_length=1, max_length=1000)

class PrijateljOut(BaseModel):
    id: int
    status: str                       # ceka | prihvaceno
    smer: str                         # primljen | poslat (dok zahtev čeka)
    code: str
    ime: str | None = None            # pravo ime tek kad oboje prihvate prijateljstvo
    oblasti: list[str] = []           # kategorije talenata iz ankete
    neprocitano: int = 0

class ClanOut(BaseModel):
    code: str
    uloga: str                        # mentor | ucenik
    ja: bool = False
    ime: str | None = None            # pravo ime samo ako ste prihvaćeni prijatelji

class KorisnikJavnoOut(BaseModel):
    anon_code: str
    oblasti: list[str] = []           # samo nazivi oblasti iz ankete, bez imena i kontakta

class RazgovorOut(BaseModel):
    tip: str                          # prijatelj | mentor | grupa
    id: int                           # id prijateljstva, mentorstva ili grupe
    code: str
    ime: str | None = None            # za prijatelja: pravo ime (prijateljstvo je prihvaćeno)
    naslov: str                       # "Prijatelj", naziv oblasti ili naziv radionice/kursa
    vrsta: str | None = None          # za grupu: radionica | kurs
    clanova: int = 0                  # za grupu: broj članova (mentor + učenici)
    ja_mentor: bool = False           # za mentorstvo: ja sam mentor, druga strana je učenik
    poslednja: str | None = None
    vreme: Vreme
    neprocitano: int = 0

class MojaGrupa(BaseModel):
    """Jedna stavka u „Moje grupe“: mentorstvo, radionica ili kurs u kom sam, u bilo kojoj ulozi."""
    id: int
    tip: str                          # mentorstvo | radionica | kurs
    uloga: str                        # mentor | ucenik (moja uloga u ovoj grupi)
    naslov: str
    oblast: OblastOut
    status: str
    clanova: int                      # mentor + učenici
    drugi_code: str | None = None     # mentorstvo: šifra druge strane
    vreme: Vreme | None = None        # radionica: termin; mentorstvo: sledeći potvrđen termin
    razgovor: bool = False            # ima razgovor u Porukama
    ceka_mene: bool = False           # mentorstvo čeka moju potvrdu (druga strana je već prihvatila)
    created_at: Vreme

class RazgovoriOut(BaseModel):
    neprocitano: int
    stavke: list[RazgovorOut]

class PrijavaPorukeIn(BaseModel):
    razlog: str = Field(min_length=3, max_length=500)

class BrisanjePorukaIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=200)
    za_sve: bool = False              # True: samo svoje poruke, nestaju i kod drugog; False: skrivaju se samo meni


# ---------- arhiva signala ----------
class ZavrsiIn(BaseModel):
    # mentor pri završetku može da upiše rešenje u Arhivu signala (anonimno); prazno = samo završi
    problem: str = Field("", max_length=2000)
    resenje: str = Field("", max_length=3000)

class ArhivaOut(BaseModel):
    id: int
    oblast: OblastOut
    teme: list[str]
    problem: str
    resenje: str
    ucenik_code: str | None
    mentor_code: str | None
    primer: bool          # iz demo baze, bez pravog mentorstva
    moze_ukloniti: bool   # učesnik tog mentorstva ili moderator
    created_at: Vreme

class ArhivaListaOut(BaseModel):
    ukupno: int
    stavke: list[ArhivaOut]

class SlicnostIn(BaseModel):
    oblast: str = ""
    teme: list[str] = Field(default_factory=list, max_length=10)
    tekst: str = Field("", max_length=5000)

class SlicanOut(BaseModel):
    slicnost: int         # 0–100
    poklapanja: list[str] = []   # reči učenika koje su se poklopile („server ≈ backend“)
    signal: ArhivaOut
