from datetime import datetime, timezone
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, field_validator

# Vremena iz baze su u UTC-u bez oznake zone; u JSON idu sa +00:00, pa ih browser tačno prevede.
Vreme = Annotated[datetime, PlainSerializer(
    lambda d: (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).isoformat(), return_type=str)]

Nivo = Literal["pocetni", "srednji", "napredni"]
Uloga = Literal["uci", "predaje"]
Mod = Literal["ucenik", "mentor"]
Stil = Literal["vizuelni", "prakticni", "teorijski", "razgovor"]
Tempo = Literal["sporo", "umeren", "brzo"]
Energija = Literal["mirna", "srednja", "visoka"]

class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)

# ---------- nalog i prijava ----------
class UserCreate(BaseModel):
    email: str = Field(max_length=100, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=200)
    ime: str = Field(min_length=2, max_length=100)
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

class Kontakt(Out):
    """Lični podaci — vraćaju se samo meni i drugoj strani otključanog mentorstva."""
    ime: str
    email: str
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

class ProfilOut(Out):
    stil: str
    tempo: str
    energija: str
    ciljevi: str
    sazetak: str

class Ja(Kontakt):
    id: int
    anon_code: str
    mod: str
    vestine: list[VestinaOut]
    profil: ProfilOut | None

class TokenOut(BaseModel):
    token: str
    korisnik: Ja

class JaUpdate(BaseModel):
    ime: str | None = Field(None, min_length=2, max_length=100)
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
    teme: str = Field("", max_length=255)

class ProfilIn(BaseModel):
    stil: Stil
    tempo: Tempo = "umeren"
    energija: Energija = "srednja"
    ciljevi: str = Field("", max_length=500)

class AnketaIn(BaseModel):
    vestine: list[VestinaIn] = Field(min_length=1, max_length=16)
    profil: ProfilIn

class VerifikacijaIn(BaseModel):
    oblast: str
    dokaz: str = Field(min_length=1, max_length=500)

# ---------- anonimni prikaz ----------
class AnonOut(Out):
    """Javno: samo šifra, veštine i stil — bez imena, škole i grada."""
    anon_code: str
    vestine: list[VestinaOut]
    profil: ProfilOut | None

class MentorKartica(AnonOut):
    skor: float | None = None

# ---------- signali ----------
class SignalIn(BaseModel):
    oblast: str
    naslov: str = Field(min_length=3, max_length=160)
    opis: str = Field("", max_length=5000)
    nivo: Nivo

class SignalOut(BaseModel):
    id: int
    oblast: OblastOut
    naslov: str
    opis: str
    nivo: str
    status: str
    created_at: Vreme
    autor_code: str

# ---------- mentorstva ----------
class MentorstvoIn(BaseModel):
    mentor_code: str = Field(max_length=12)
    oblast: str

class TerminIn(BaseModel):
    vreme: datetime
    trajanje_min: int = Field(60, ge=15, le=240)
    napomena: str = Field("", max_length=500)

class TerminOut(Out):
    id: int
    vreme: Vreme
    trajanje_min: int
    status: str
    napomena: str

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
    created_at: Vreme

# ---------- radionice ----------
class RadionicaIn(BaseModel):
    oblast: str
    naslov: str = Field(min_length=3, max_length=160)
    opis: str = Field("", max_length=5000)
    nivo: Nivo
    vreme: datetime
    trajanje_min: int = Field(90, ge=30, le=300)
    min_ucesnika: int = Field(4, ge=1, le=12)
    max_ucesnika: int = Field(6, ge=1, le=12)
    link: str | None = Field(None, max_length=255)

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
    link: str | None                 # samo mentoru i prijavljenima
