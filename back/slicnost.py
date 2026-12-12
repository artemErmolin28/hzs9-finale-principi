"""Prepoznavanje sličnih signala i pretraga Arhive signala, bez AI-ja i bez spoljnih biblioteka.

Tekst se deli na reči; svaka reč dobija koren (bez padeža: Pythonu → python, komponentu → kompon) i srodne pojmove
(server, API, Flask → #backend). Reč učenika je "pokrivena" ako arhivirano pitanje ima isti koren, isti pojam ili koren
koji se razlikuje za grešku u kucanju (pyton ≈ python). Retke reči vrede više od čestih (IDF), pa "kako"/"ne znam"
ne prave poklapanje. Rezultat je 0–1 i lista reči koje su se poklopile, da učenik vidi zašto mu je ponuđeno.
"""
import math
import re
from dataclasses import dataclass, field
from functools import lru_cache
from difflib import SequenceMatcher

PRAG = 0.5        # od koliko se nudi "već je odgovoreno"
NAJVISE = 3       # koliko predloga najviše

def bez_kvacica(t: str) -> str:
    return t.lower().replace("đ", "dj").translate(str.maketrans("čćšž", "ccsz"))

# Reči koje ništa ne govore o problemu (već bez kvačica).
NEBITNE = set("""
kako sta sto sam si je smo ste su bih bi biti bio bila koji koja koje kojih ovo ovaj ova taj ta to te tog toga tom tome
znam znas zna zelim zelis hocu hoces treba trebam moram mogu mozes moze moj moja moje mog mom tvoj tvoja svoj svoja svoje svog svom
nije nisam nema nemam jos kad kada dok jer ali ili pa i a u o na za od do iz sa bez kroz preko pri po pre posle oko kod
sve svi svaki svaka svako neki neka neko nesto nista nekako uvek stalno bas bas bas jako veoma previse mnogo malo vise manje
da ne se me mi te ti mu ga je nam vam ih im njih nju on ona ono oni vi mene meni tebe tebi sebe sebi
imam imas ima problem problema pomoc pomozite molim hitno pitanje pitam zanima interesuje
naucim nauci naucio naucila nauciti ucim uci uciti razumem razume kapiram shvatam uradim radim radi rade raditi
napravim napravi praviti pravim pravi nadjem nadjes nadje koristim koristi hteo htela volim vec samo sad sada dobro
onda tada ovde tamo zasto gde jedan jedna jedno jedne dva dve tri prvi prva zapravo tacno uopste ceo cela isto isti iste
put puta nekog neku neki izmedju odakle pocnem pocnem pocetak pojma ideju nacin
how to and the is in my of a an it what why do does
""".split())

# Nastavci koji se skidaju da padeži i glagolski oblici dođu na isti koren (najduži prvo, samo jedan).
NASTAVCI = sorted(set("""
ovima evima ama ima ovi evi ova eva ove eve ovo om em og eg oj ih im am as amo ate aju es emo ete ati iti eti uti ju
u a e i o
""".split()), key=len, reverse=True)

# Srodni pojmovi. Prefiks hvata sve oblike reči (gitar → gitara, gitari); "=reč" mora da bude baš ta reč (api, rest, niz),
# da kratki prefiks ne uhvati nešto drugo (rest → restoran). shortcut: ručni rečnik umesto AI-ja; dopunjavati po potrebi.
POJMOVI = {
    "backend": "backend bekend server =api =apija =apiju endpoint =rest flask django fastapi express =node nodejs =ruta =rute =rutu",
    "frontend": "frontend =html =css javascript =js sajt stranic =web websajt fetch",
    "python": "python pajton pandas =pip =py",
    "podaci": "csv excel tabel kolon podat prosek prosecn fajl ucitam ucitav procit",
    "baze": "=baza =baze =bazi =bazu =bazom bazama sql upit postgres mysql sqlite =join spoj",
    "react": "react useeffect usestate =hook hooks komponent rerender render =jsx =state =props",
    "algoritmi": "algoritm rekurz sortir =niz nizov =c++ =cpp petlj pokazivac pointer",
    "figma": "figm =auto layout prototip wirefram =ui =ux dugm",
    "grafika": "logo brend tipograf photoshop ilustrat poster =font fontov",
    "matematika": "matemat prijemn jednacin nejednac kvadrat parabol funkcij izvod integral trigonom =nula =nule =nulu",
    "fizika": "fizik =sila =sile =silu silama brzin ubrzanj energij njutn newton kretanj",
    "hemija": "hemij reakcij jedinjenj periodn kiselin molov",
    "gitara": "gitar akord barre =bare =zica =zice =zicu zicama prag svir strum",
    "crtanje": "crtan crtam crtez skic perspektiv sencen portret olovk",
    "fotografija": "fotograf fotk kamer blend ekspozic objektiv =iso",
    "engleski": "englesk english gramatik konverzac izgovor vokabul",
    "nemacki": "nemack deutsch german",
    "biznis": "biznis firm marketing prodaj budzet finansij startap startup preduzet",
    "sport": "trening trenir kondicij kosark =sah sahu teretan trcan fudbal",
    "elektronika": "arduino elektron senzor lemlj =led diod otpornik",
}
_POJMOVI = [(p, [x for x in reci.split()]) for p, reci in POJMOVI.items()]

def koren(w: str) -> str:
    for n in NASTAVCI:
        if w.endswith(n) and len(w) - len(n) >= 3:
            w = w[: -len(n)]
            break
    return w[:6]

def pojmovi(w: str) -> set[str]:
    return {p for p, lista in _POJMOVI if any(w == x[1:] if x[0] == "=" else w.startswith(x) for x in lista)}

@dataclass
class Rec:
    tekst: str          # kako je napisana (za objašnjenje)
    koren: str
    pojmovi: set[str]

def reci(t: str) -> list[Rec]:
    """Reči koje nešto znače, svaka jednom (po korenu)."""
    out, vidjeni = [], set()
    for orig in re.findall(r"[\wčćšžđ+#]+", (t or "").lower()):
        w = bez_kvacica(orig)
        if w in NEBITNE or len(w) < 2 or w.isdigit():
            continue
        r = Rec(orig, koren(w) if len(w) >= 3 else w, pojmovi(w))
        if len(w) < 3 and not r.pojmovi:   # kratko (js, ui) vredi samo kao pojam
            continue
        if r.koren not in vidjeni:
            vidjeni.add(r.koren)
            out.append(r)
    return out

@dataclass
class Dokument:
    id: int
    oblast: str
    tekst: str          # pitanje i oznake (za pretragu i rešenje)
    pitanje: str = ""   # samo pitanje, za proveru "isti tekst"; prazno = tekst
    reci: list[Rec] = field(init=False)
    koreni: set[str] = field(init=False)
    pojmovi: set[str] = field(init=False)

    def __post_init__(self):
        self.reci = reci(self.tekst)
        self.koreni = {r.koren for r in self.reci}
        self.pojmovi = set().union(*(r.pojmovi for r in self.reci))

@lru_cache(maxsize=4096)
def dokument(id: int, oblast: str, tekst: str, pitanje: str = "") -> Dokument:
    """Isti upis se ne deli na reči pri svakom kucanju; izmenjen tekst daje novi ključ."""
    return Dokument(id, oblast, tekst, pitanje)

def _tezine(docs: list[Dokument]):
    """IDF: koren koji je u mnogo dokumenata vredi manje; nepoznat koren vredi kao najređi."""
    n = max(len(docs), 1)
    df: dict[str, int] = {}
    for d in docs:
        for k in d.koreni:
            df[k] = df.get(k, 0) + 1
    return lambda k: math.log(1 + n / df.get(k, 0.5))

def _slicni_koreni(k: str, recnik: set[str]) -> set[str]:
    """Greška u kucanju: isti prvi znak, dužina ±1, sličnost niza slova ≥ 0.8 (pyton ≈ python, bakend ≈ backen)."""
    if len(k) < 4:
        return set()
    return {x for x in recnik if x[0] == k[0] and abs(len(x) - len(k)) <= 1 and x != k
            and SequenceMatcher(None, k, x).ratio() >= 0.8}

def _ocena(upit: list[tuple[Rec, float]], fuzzy: dict[str, set[str]], d: Dokument, tezina,
           treba_rec: bool = True) -> tuple[float, list[str]]:
    ukupno = pogodjeno = 0.0
    objasnjenje, direktno = [], False
    for r, w in upit:
        ukupno += w
        if r.koren in d.koreni:
            pogodjeno += w
            direktno = True
            objasnjenje.append(r.tekst)
        elif r.pojmovi & d.pojmovi:
            pogodjeno += 0.85 * w   # isti pojam, druga reč: skoro isto kao ista reč
            p = sorted(r.pojmovi & d.pojmovi)[0]
            objasnjenje.append(r.tekst if r.tekst == p else f"{r.tekst} ≈ {p}")
        elif fuzzy.get(r.koren, set()) & d.koreni:
            pogodjeno += 0.8 * w
            direktno = True
            objasnjenje.append(r.tekst)
    # samo širok pojam (C++ i rekurzija su oba "algoritmi") nije isto pitanje: treba bar jedna ista reč (pretraga to ne traži)
    if not ukupno or not pogodjeno or (treba_rec and not direktno):
        return 0.0, []
    pokrivenost = pogodjeno / ukupno
    # koliki deo arhiviranog pitanja je pogođen: kratko pitanje ne sme da bude 100% slično svakom dugom tekstu
    dok = sum(tezina(k) for k in d.koreni) or 1
    deo_dok = min(1.0, pogodjeno / dok)
    return 0.8 * pokrivenost + 0.2 * deo_dok, list(dict.fromkeys(objasnjenje))[:6]

def _upit(tekst: str, oznake: list[str], docs: list[Dokument]):
    tezina = _tezine(docs)
    moje = reci(tekst)
    koreni_teksta = {r.koren for r in moje}
    # oznake (npr. #Python) pomažu, ali upola manje od onoga što je učenik napisao
    dodatne = [r for r in reci(" ".join(oznake)) if r.koren not in koreni_teksta]
    upit = [(r, tezina(r.koren)) for r in moje] + [(r, 0.5 * tezina(r.koren)) for r in dodatne]
    recnik = set().union(*(d.koreni for d in docs)) if docs else set()
    fuzzy = {r.koren: _slicni_koreni(r.koren, recnik) for r, _ in upit if r.koren not in recnik}
    return moje, upit, fuzzy, tezina

def najslicniji(tekst: str, oznake: list[str], docs: list[Dokument], prag: float = PRAG,
                najvise: int = NAJVISE) -> list[tuple[float, Dokument, list[str]]]:
    """Najsličnija arhivirana pitanja: (ocena 0–1, dokument, reči koje su se poklopile), najbolje prvo."""
    moje, upit, fuzzy, tezina = _upit(tekst, oznake, docs)
    if len(moje) < 2:   # jedna reč ("python") je premalo za "isto pitanje"
        return []
    isti = bez_kvacica(" ".join(tekst.split()))
    out = []
    for d in docs:
        sm = SequenceMatcher(None, isti, bez_kvacica(" ".join((d.pitanje or d.tekst).split())))
        if sm.quick_ratio() >= 0.9 and sm.ratio() >= 0.9:   # isti ili skoro isti tekst
            out.append((1.0, d, [r.tekst for r in moje][:6]))
            continue
        o, zasto = _ocena(upit, fuzzy, d, tezina)
        if o >= prag:
            out.append((round(o, 2), d, zasto))
    out.sort(key=lambda x: (-x[0], -x[1].id))
    return out[:najvise]

def pretraga(q: str, docs: list[Dokument]) -> list[Dokument]:
    """Pretraga arhive: dokument mora da pokrije bar pola upita (ista reč, pojam ili greška u kucanju),
    ili da sadrži sve upisane delove reči (za kod, npr. "csv.DictReader"). Najbolje prvo."""
    if not q.strip():
        return list(docs)
    moje, upit, fuzzy, tezina = _upit(q, [], docs)
    delovi = bez_kvacica(q).split()
    rang = []
    for d in docs:
        o, _ = _ocena(upit, fuzzy, d, tezina, treba_rec=False) if upit else (0.0, [])
        if all(x in bez_kvacica(d.tekst) for x in delovi):
            o = max(o, 0.99)
        if o >= 0.5:
            rang.append((o, d))
    rang.sort(key=lambda x: (-x[0], -x[1].id))
    return [d for _, d in rang]
