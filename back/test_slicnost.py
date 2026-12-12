"""Provera prepoznavanja sličnih signala (back/slicnost.py) na primerima iz arhive, bez baze i servera.
Pokretanje: cd back && python test_slicnost.py  → mora da završi sa "SLIČNOST RADI"."""
import sys
from slicnost import Dokument, najslicniji, pretraga

# (oblast, teme, problem) — isti primeri kao PRIMERI_ARHIVE u main.py, plus nekoliko koji liče jedni na druge
ARHIVA = [
    ("it", "Python", "Ne razumem kako da pročitam podatke iz CSV fajla u Pythonu i izračunam prosek jedne kolone. Dobijam grešku da ne mogu da saberem string i broj."),
    ("it", "React / Web Dev", "U Reactu mi se komponenta beskonačno ponovo crta kad u useEffect pozovem fetch i postavim state."),
    ("it", "Python", "Želim da naučim backend u Pythonu, ali ne znam odakle da počnem ni šta je zapravo API."),
    ("dizajn", "UI/UX u Figmi", "Ne znam kako da napravim dugme u Figmi koje se samo širi kad promenim tekst, svaki put ručno povlačim ivice."),
    ("nauka", "Priprema za prijemni iz matematike", "Na prijemnom iz matematike se stalno zbunim kod kvadratnih nejednačina, ne znam kada je rešenje između nula a kada van njih."),
    ("umetnost", "Gitara", "Ne mogu čisto da odsviram barre akord F na gitari, žice zuje i bole me prsti."),
    ("it", "Baze podataka", "Ne razumem kako da spojim dve tabele u SQL-u, JOIN mi vraća duple redove."),
    ("nauka", "Fizika", "Ne razumem drugi Njutnov zakon i kako da izračunam ubrzanje kad na telo deluje više sila."),
    ("it", "", "rekurzija"),
]
docs = [Dokument(i, o, f"{p} {t}", p) for i, (o, t, p) in enumerate(ARHIVA)]

# (oblast, oznake, šta učenik piše, indeks koji mora biti prvi ili None = ništa ne sme da se ponudi)
SLUCAJEVI = [
    # drugim rečima, padeži, bez kvačica
    ("it", ["Python"], "hocu da naucim backend u python", 2),
    ("it", [], "kako se pravi server i api u pajtonu", 2),
    ("it", [], "zanima me kako radi bekend i rest api", 2),
    ("it", [], "kako da napravim svoj API sa FastAPI ili Flask", 2),
    ("it", [], "kako da ucitam csv tabelu i nadjem prosek kolone", 0),
    ("it", [], "dobijam gresku kad saberem string i broj u pythonu", 0),
    ("it", [], "kako da procitam excel fajl i izracunam prosecnu ocenu", 0),
    ("it", [], "useEffect mi stalno rerenderuje komponentu", 1),
    ("it", [], "react komponenta se beskonacno renderuje posle fetch poziva", 1),
    ("it", [], "kako da spojim dve tabele u bazi, join pravi duplikate", 6),
    ("it", [], "sql upit vraca iste redove vise puta", 6),
    ("dizajn", [], "kako da napravim dugme u figmi koje se samo siri", 3),
    ("dizajn", [], "auto layout u figmi, dugme da prati duzinu teksta", 3),
    ("nauka", [], "ne kapiram kvadratne nejednacine za prijemni", 4),
    ("nauka", [], "kad je resenje kvadratne nejednacine izmedju nula", 4),
    ("nauka", [], "kako da izracunam ubrzanje kad deluje vise sila", 7),
    ("nauka", [], "ne razumem Njutnove zakone iz fizike", 7),
    ("umetnost", [], "bole me prsti kad sviram akorde na gitari", 5),
    ("umetnost", [], "ne mogu da odsviram barre akord F, žice mi zuje", 5),
    ("umetnost", [], "F akord mi zuji na gitari", 5),
    # greške u kucanju
    ("it", [], "hocu da naucim bakend u pyton", 2),
    ("it", [], "recat komponenta se stalno renderuje", 1),
    ("nauka", [], "kvadratne nejednacne na prijemnom", 4),
    # ne sme da ponudi
    ("it", [], "kako da napravim igricu u unity", None),
    ("it", ["C++ i algoritmi"], "hocu da naucim C++ i pokazivace", None),
    ("it", ["Python"], "python", None),
    ("it", [], "kako da napravim sajt za prodavnicu cipela", None),
    ("it", [], "kako da instaliram linux na stari laptop", None),
    ("dizajn", [], "kako da napravim logo za svoj brend", None),
    ("nauka", [], "kako da balansiram hemijsku jednacinu", None),
    ("umetnost", [], "kako da crtam portret olovkom", None),
    ("umetnost", [], "kako da podesim ekspoziciju na kameri", None),
    ("it", [], "zelim da naucim", None),
    ("it", ["C++ i algoritmi"], "kako rade pokazivaci u c++", None),        # isti širok pojam kao rekurzija, ali nije isto pitanje
    ("it", [], "pomoc hitno", None),
    ("it", [], "", None),
]

greske = []
for oblast, oznake, tekst, treba in SLUCAJEVI:
    r = najslicniji(tekst, oznake, [d for d in docs if d.oblast == oblast])
    prvi = r[0] if r else None
    ok = (prvi is None) if treba is None else (prvi is not None and prvi[1].id == treba and prvi[0] >= 0.5)
    if not ok:
        greske.append(f"  {tekst!r}: dobio {prvi and (round(100 * prvi[0]), prvi[1].id)}, treba {treba}")
    elif prvi:
        assert prvi[2], f"bez objašnjenja poklapanja: {tekst!r}"

# isti tekst = 100%
r = najslicniji(ARHIVA[4][2], [], docs)
assert r and r[0][1].id == 4 and r[0][0] == 1.0, r

# pretraga arhive: delovi reči, bez kvačica, srodni pojmovi; prazan upit vraća sve
assert [d.id for d in pretraga("GITARA zice", docs)] == [5]
assert pretraga("server", docs)[0].id == 2
assert pretraga("pajton csv", docs)[0].id == 0
assert pretraga("nejednačine", docs)[0].id == 4
assert len(pretraga("", docs)) == len(docs)
assert pretraga("unity igrica", docs) == []

if greske:
    print(f"{len(greske)} od {len(SLUCAJEVI)} slučajeva ne prolazi:\n" + "\n".join(greske))
    sys.exit(1)
print(f"SLIČNOST RADI ({len(SLUCAJEVI)} slučajeva)")
