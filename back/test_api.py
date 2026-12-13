"""Test celog toka API-ja na privremenoj SQLite bazi.
Pokretanje (iz foldera back/): pip install httpx && python test_api.py"""
import json, os, sys, tempfile
os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(tempfile.mkdtemp(), "test.db")
os.environ["ADMIN_EMAILS"] = "admin@x.rs"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fastapi.testclient import TestClient
import main
c = TestClient(main.app)
def ok(r, code=200):
    assert r.status_code == code, (r.status_code, r.text)
    return r.json()
# umesto EmailJS-a: kod se pamti ovde
kodovi = {}
main.posta.posalji_kod = lambda email, ime, kod, svrha="potvrda": kodovi.__setitem__(email, kod)

def reg(email, ime):
    j = ok(c.post("/auth/registracija", json={"email": email, "password": "lozinka123", "ime": ime, "godine": 17, "kontakt": "@" + ime}))
    assert j["kod_poslat"] and "token" not in j
    j = ok(c.post("/auth/potvrdi", json={"email": email, "kod": kodovi[email]}))
    return {"Authorization": "Bearer " + j["token"]}, j["korisnik"]

ok(c.post("/auth/registracija", json={"email": "mali@x.rs", "password": "lozinka123", "ime": "Mali", "godine": 7}), 422)
ok(c.post("/auth/registracija", json={"email": "bez@x.rs", "password": "lozinka123", "ime": "Bez"}), 422)

# potvrda emaila: pogrešan kod, nepotvrđen nalog na prijavi, pauza za novi kod, ponovna registracija
ok(c.post("/auth/registracija", json={"email": "novi@x.rs", "password": "lozinka123", "ime": "Novi", "godine": 16}))
prvi = kodovi["novi@x.rs"]
r = c.post("/auth/potvrdi", json={"email": "novi@x.rs", "kod": "000000" if prvi != "000000" else "111111"})
assert r.status_code == 400 and "Preostalo pokušaja: 4" in r.text, r.text
ok(c.post("/auth/kod-ponovo", json={"email": "novi@x.rs"}), 429)
ok(c.post("/auth/prijava", json={"email": "novi@x.rs", "password": "lozinka123"}), 429)   # kod je upravo poslat
ok(c.post("/auth/registracija", json={"email": "novi@x.rs", "password": "lozinka456", "ime": "Novi", "godine": 16}))   # nepotvrđen se zamenjuje
j = ok(c.post("/auth/potvrdi", json={"email": "novi@x.rs", "kod": kodovi["novi@x.rs"]}))
assert j["token"]
ok(c.post("/auth/potvrdi", json={"email": "novi@x.rs", "kod": kodovi["novi@x.rs"]}), 400)   # kod je jednokratan
ok(c.post("/auth/registracija", json={"email": "novi@x.rs", "password": "lozinka123", "ime": "Novi", "godine": 16}), 409)
for i in range(3):   # još 3 ponovne registracije nepotvrđenog naloga → 5 kodova na adresu za sat
    ok(c.post("/auth/registracija", json={"email": "spam@x.rs", "password": "lozinka123", "ime": "Spam", "godine": 20}))
ok(c.post("/auth/registracija", json={"email": "spam@x.rs", "password": "lozinka123", "ime": "Spam", "godine": 20}))
ok(c.post("/auth/registracija", json={"email": "spam@x.rs", "password": "lozinka123", "ime": "Spam", "godine": 20}))
ok(c.post("/auth/registracija", json={"email": "spam@x.rs", "password": "lozinka123", "ime": "Spam", "godine": 20}), 429)
assert "token" in ok(c.post("/auth/prijava", json={"email": "novi@x.rs", "password": "lozinka456"}))
M, mj = reg("mentor@x.rs", "Mila")
M_code = mj["anon_code"]
U, uj = reg("ucenik@x.rs", "Uros")
A, aj = reg("admin@x.rs", "Admin")
assert aj["uloga"] == "admin" and mj["uloga"] == "korisnik"
assert [o["slug"] for o in ok(c.get("/oblasti"))][:2] == ["it", "dizajn"]
# anketa sa više stilova
ok(c.put("/anketa", headers=U, json={"vestine": [{"oblast": "it", "uloga": "uci", "nivo": "pocetni"}], "profil": {"stilovi": ["prakticni", "korak"]}}))
ok(c.put("/anketa", headers=M, json={"vestine": [{"oblast": "it", "uloga": "uci", "nivo": "srednji"}], "profil": {"stilovi": ["korak"]}}))
# dokaz znanja (GitHub, portfolio, sertifikat): samo http link, admin odobrava i bira poene (podrazumevano 50)
ok(c.get("/provera/it", headers=M), 404)   # mini-testa više nema
ok(c.post("/anketa/verifikacija", headers=M, json={"oblast": "it", "vrsta": "github", "dokaz": "github.com/mila"}), 422)
ok(c.post("/anketa/verifikacija", headers=M, json={"oblast": "it", "vrsta": "github", "dokaz": "https://github.com/mila"}))
assert ok(c.get("/auth/ja", headers=M))["statistika"]["nov"]
ok(c.get("/admin/verifikacije", headers=M), 403)
pend = ok(c.get("/admin/verifikacije", headers=A)); assert len(pend) == 1 and pend[0]["vrsta"] == "github"
ok(c.post(f"/admin/verifikacije/{pend[0]['id']}", headers=A, json={"potvrdi": True}))
r = ok(c.get("/auth/ja", headers=M)); assert r["statistika"]["poeni"] == 50 and not r["statistika"]["nov"], r["statistika"]
assert next(v for v in r["vestine"] if v["uloga"] == "predaje")["nacin"] == "github"
ok(c.post("/anketa/verifikacija", headers=M, json={"oblast": "dizajn", "vrsta": "portfolio", "dokaz": "https://behance.net/mila"}))
pend = ok(c.get("/admin/verifikacije", headers=A)); assert len(pend) == 1
ok(c.post(f"/admin/verifikacije/{pend[0]['id']}", headers=A, json={"potvrdi": True, "poeni": 501}), 422)
ok(c.post(f"/admin/verifikacije/{pend[0]['id']}", headers=A, json={"potvrdi": True, "poeni": 30}))   # admin bira koliko
# mentori: učenik vidi mentora sa statistikom (bez proseka dok nema 3 ocene)
kart = ok(c.get("/mentori?oblast=it", headers=U)); assert len(kart) == 1 and kart[0]["statistika"]["poeni"] == 80 and kart[0]["statistika"]["prosek"] is None
code = kart[0]["anon_code"]
# signal → mentor prihvata (brz odgovor) → učenik prihvata → završeno → ocena
sig = ok(c.post("/signali", headers=U, json={"oblast": "it", "naslov": "C++ i algoritmi", "opis": "rekurzija", "nivo": "pocetni"}))
# tabla se vidi u modu Mentor; radnja iz drugog režima nije greška, nego prebacuje režim (isti nalog i uči i predaje)
assert ok(c.get("/signali/tabla", headers=M)) == []                 # Mila je još u modu Učenik
ok(c.put("/auth/ja/mod", headers=M, json={"mod": "mentor"}))
ms_sig = ok(c.post("/signali", headers=M, json={"oblast": "dizajn", "naslov": "I mentor nešto uči", "nivo": "pocetni"}))
assert ok(c.get("/auth/ja", headers=M))["mod"] == "ucenik"
ok(c.post(f"/signali/{ms_sig['id']}/otkazi", headers=M))
ok(c.put("/auth/ja/mod", headers=M, json={"mod": "mentor"}))
tabla = ok(c.get("/signali/tabla", headers=M)); assert [s["id"] for s in tabla] == [sig["id"]]
assert tabla[0]["autor_vestine"] == [] and "ime" not in tabla[0], tabla[0]   # stara anketa ("uci") nema veštine; ime se ne šalje
# signal iz oblasti koju mentor nije potvrdio: ne vidi ga i ne može da ga prihvati
ok(c.put("/anketa", headers=M, json={"vestine": [{"oblast": "it", "uloga": "predaje", "nivo": "napredni"}, {"oblast": "dizajn", "uloga": "predaje", "nivo": "srednji"}, {"oblast": "sport", "uloga": "predaje", "nivo": "srednji"}], "profil": {"stilovi": ["korak"]}}))
sig_sport = ok(c.post("/signali", headers=U, json={"oblast": "sport", "naslov": "Kondicija", "nivo": "pocetni"}))
assert sig_sport["id"] in [s["id"] for s in ok(c.get("/signali/tabla", headers=M))]   # signali stižu i bez dokaza u toj oblasti
ok(c.post(f"/signali/{sig_sport['id']}/otkazi", headers=U))
ok(c.put("/auth/ja/mod", headers=M, json={"mod": "ucenik"}))
ms = ok(c.post(f"/signali/{sig['id']}/prihvati", headers=M))   # iz režima Učenik: prihvata i prelazi u Mentor
assert ok(c.get("/auth/ja", headers=M))["mod"] == "mentor"
ceka = lambda h: next(x for x in ok(c.get("/grupe/moje", headers=h)) if x["id"] == ms["id"])["ceka_mene"]
assert ceka(U) and not ceka(M)                                   # mentor je prihvatio, čeka se učenik
assert ok(c.get("/grupe/moje", headers=U))[0]["id"] == ms["id"]   # ono što čeka mene je prvo
ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=U, json={"zvezdice": 5}), 409)
r = ok(c.post(f"/mentorstva/{ms['id']}/prihvati", headers=U)); assert r["otkljucano"] and not ceka(U) and r["druga_strana"]["ime"] == "Mila" and r["druga_strana"]["godine"] == 17
# Arhiva signala: mentor pri završetku upisuje rešenje, vidi se samo pod šiframa
ar0 = ok(c.get("/arhiva", headers=U)); assert ar0["ukupno"] == 6 and all(x["primer"] and not x["moze_ukloniti"] for x in ar0["stavke"])
ok(c.post(f"/mentorstva/{ms['id']}/zavrsi", headers=U, json={"resenje": "Rekurziju smo prošli kroz faktorijel i stablo poziva."}), 403)
ok(c.post(f"/mentorstva/{ms['id']}/zavrsi", headers=U), 403)   # učenik ne završava mentorstvo, ni bez rešenja
ok(c.post(f"/mentorstva/{ms['id']}/zavrsi", headers=M, json={"resenje": "kratko"}), 422)
ok(c.post(f"/mentorstva/{ms['id']}/zavrsi", headers=M, json={"resenje": "Rekurziju smo prošli kroz faktorijel: bazni slučaj, pa poziv sa manjim brojem, i crtanje stabla poziva."}))
ok(c.post(f"/mentorstva/{ms['id']}/zavrsi", headers={**M, "Content-Type": "application/json"}, content=b""), 409)   # prazno telo kao iz browsera: nije 422
ar = ok(c.get("/arhiva", headers=U)); upis = ar["stavke"][0]
assert ar["ukupno"] == 7 and upis["problem"] == "rekurzija" and upis["mentor_code"] == r["druga_strana_code"] and upis["moze_ukloniti"] and not upis["primer"], upis
assert "Mila" not in json.dumps(ar) and "@" not in json.dumps(ar)          # bez imena i mejlova
assert [x["teme"] for x in ok(c.get("/arhiva?q=GITARA zice", headers=U))["stavke"]] == [["Gitara"]]   # bez obzira na kvačice i velika slova
assert len(ok(c.get("/arhiva?oblast=dizajn", headers=U))["stavke"]) == 1
sl = ok(c.post("/arhiva/slicni", headers=U, json={"oblast": "umetnost", "tekst": "ne mogu da odsviram barre akord F, žice mi zuje"}))
assert sl and sl[0]["signal"]["teme"] == ["Gitara"] and sl[0]["slicnost"] >= 45, sl
isti = ok(c.post("/arhiva/slicni", headers=U, json={"oblast": "nauka", "tekst": ar0["stavke"][1]["problem"]}))
assert isti[0]["slicnost"] == 100, isti
assert ok(c.post("/arhiva/slicni", headers=U, json={"oblast": "sport", "tekst": "ne mogu da odsviram barre akord F, žice mi zuje"})) == []
assert ok(c.post("/arhiva/slicni", headers=U, json={"oblast": "umetnost", "tekst": "kratko"})) == []
# drugim rečima, bez kvačica, sa srodnim pojmovima → pogađa; nepovezano ili samo jedna reč → ništa
for oblast, tekst, oznake, treba in [
    ("it", "hocu da naucim backend u python", ["Python"], "backend"), ("it", "kako se pravi server i api u pajtonu", [], "backend"),
    ("it", "kako da ucitam csv tabelu i nadjem prosek kolone", [], "CSV"), ("it", "useEffect mi stalno rerenderuje komponentu", [], "useEffect"),
    ("nauka", "ne kapiram kvadratne nejednacine za prijemni", [], "nejednačin"), ("umetnost", "bole me prsti kad sviram akorde na gitari", [], "barre"),
    ("it", "kako da napravim igricu u unity", [], None), ("it", "hocu da naucim C++ i pokazivace", ["C++ i algoritmi"], None),
    ("nauka", "ne razumem Njutnove zakone iz fizike", [], None), ("it", "python", ["Python"], None)]:
    sl = ok(c.post("/arhiva/slicni", headers=U, json={"oblast": oblast, "tekst": tekst, "teme": oznake}))
    assert (treba in sl[0]["signal"]["problem"] and sl[0]["slicnost"] >= 50 and sl[0]["poklapanja"]) if treba else sl == [], (tekst, sl[:1])
assert ok(c.post("/arhiva/slicni", headers=U, json={"oblast": "it", "tekst": "kako da napravim sajt za prodavnicu cipela"})) == []
ok(c.delete(f"/arhiva/{ar0['stavke'][0]['id']}", headers=U), 403)          # primer briše samo moderator
ok(c.delete(f"/arhiva/{ar0['stavke'][0]['id']}", headers=A))
ok(c.delete(f"/arhiva/{upis['id']}", headers=U))                           # učenik povlači svoj problem iz arhive
assert ok(c.get("/arhiva", headers=U))["ukupno"] == 5
ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=M, json={"zvezdice": 5}), 403)
r = ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=U, json={"zvezdice": 4, "pohvale": ["Jasno objašnjava"], "komentar": "super"})); assert r["ocenjeno"]
ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=U, json={"zvezdice": 5}), 409)
st = ok(c.get("/auth/ja", headers=M))["statistika"]
assert st["poeni"] == 50 + 30 + 10 + 5 and st["broj_ocena"] == 1 and st["prosek"] is None, st
# zahtev po šifri (drugi tok) → mentor prihvata
ms2 = ok(c.post("/mentorstva", headers=U, json={"mentor_code": code, "oblast": "it"}))
ok(c.post("/mentorstva", headers=U, json={"mentor_code": code, "oblast": "it"}), 409)
r = ok(c.post(f"/mentorstva/{ms2['id']}/prihvati", headers=M)); assert r["otkljucano"]
# termini: mentor predloži, učenik odbije sve (poruka ide u razgovor), mentor predloži ponovo, učenik izabere
from datetime import datetime, timedelta, timezone
za = lambda dana: (datetime.now(timezone.utc) + timedelta(days=dana)).isoformat()
mid = ms2["id"]
ok(c.post(f"/mentorstva/{mid}/termini", headers=U, json={"termini": [{"vreme": za(1)}]}), 403)
ok(c.post(f"/mentorstva/{mid}/termini", headers=M, json={"termini": [{"vreme": za(-1)}]}), 400)
ok(c.post(f"/mentorstva/{mid}/termini", headers=M, json={"termini": []}), 422)
r = ok(c.post(f"/mentorstva/{mid}/termini", headers=M, json={"termini": [{"vreme": za(1)}, {"vreme": za(2), "nacin": "uzivo", "mesto": "biblioteka"}]}))
assert [t["status"] for t in r["termini"]] == ["predlozen", "predlozen"] and r["termini"][1]["mesto"] == "biblioteka"
obv = ok(c.get("/obavestenja", headers=U)); assert any(o["tip"] == "termin" and o["mentorstvo_id"] == mid for o in obv["stavke"]), obv
r = ok(c.post(f"/mentorstva/{mid}/termini/odbij", headers=U, json={"poruka": "mogu samo vikendom"}))
assert {t["status"] for t in r["termini"]} == {"odbijen"}
r = ok(c.post(f"/mentorstva/{mid}/termini", headers=M, json={"termini": [{"vreme": za(3)}, {"vreme": za(4)}]}))
izabran = [t for t in r["termini"] if t["status"] == "predlozen"][1]["id"]
ok(c.post(f"/mentorstva/{mid}/termini/{izabran}/potvrdi", headers=M), 403)
r = ok(c.post(f"/mentorstva/{mid}/termini/{izabran}/potvrdi", headers=U))
assert [t["status"] for t in r["termini"] if t["id"] == izabran] == ["potvrdjen"] and not any(t["status"] == "predlozen" for t in r["termini"])
ok(c.post(f"/mentorstva/{mid}/termini/{izabran}/odrzan", headers=M), 403)   # održan potvrđuje učenik
ok(c.post(f"/mentorstva/{mid}/termini/{izabran}/odrzan", headers=U), 409)   # čas još nije počeo
ok(c.post(f"/mentorstva/{mid}/ocena", headers=U, json={"zvezdice": 5}), 409)
with main.SessionLocal() as db:   # vreme prolazi: čas je bio juče
    db.get(main.models.Termin, izabran).vreme = main.sad() - timedelta(days=1); db.commit()
r = ok(c.post(f"/mentorstva/{mid}/termini/{izabran}/odrzan", headers=U)); assert r["status"] == "aktivno"
ok(c.post(f"/mentorstva/{mid}/termini/{izabran}/odrzan", headers=U), 409)
ok(c.post(f"/mentorstva/{mid}/ocena", headers=U, json={"zvezdice": 5}))   # posle održanog termina može ocena
# poruke: obe strane, nepoznat ne vidi, jedno obaveštenje po razgovoru
ok(c.get(f"/mentorstva/{mid}/poruke", headers=A), 404)
ok(c.post(f"/mentorstva/{mid}/poruke", headers=M, json={"tekst": "Ćao! Vidimo se u subotu."}))
ok(c.post(f"/mentorstva/{mid}/poruke", headers=M, json={"tekst": "Ponesi laptop."}))
ok(c.post(f"/mentorstva/{mid}/poruke", headers=M, json={"tekst": ""}), 422)
obv = ok(c.get("/obavestenja", headers=U)); assert sum(o["tip"] == "poruka" and not o["procitano"] for o in obv["stavke"]) == 1, obv
assert any(o["tip"] == "poruka" and M_code in o["tekst"] for o in obv["stavke"]) and not any("Mila" in o["tekst"] for o in obv["stavke"]), obv   # bez imena u obaveštenju
assert next(x for x in ok(c.get("/mentorstva", headers=U)) if x["id"] == mid)["broj_poruka"] == 1   # bedž na dugmetu Poruke dok razgovor nije otvoren
por = ok(c.get(f"/mentorstva/{mid}/poruke", headers=U))
assert [p["tekst"] for p in por] == ["Termini mi ne odgovaraju: mogu samo vikendom", "Ćao! Vidimo se u subotu.", "Ponesi laptop."] and por[0]["moja"] and not por[1]["moja"], por
obv = ok(c.get("/obavestenja", headers=U)); assert not any(o["tip"] == "poruka" and not o["procitano"] for o in obv["stavke"])
assert next(x for x in ok(c.get("/mentorstva", headers=U)) if x["id"] == mid)["broj_poruka"] == 0   # otvoren razgovor: bedž nestaje
dm = ok(c.post(f"/mentorstva/{mid}/poruke", headers=U, json={"tekst": "Pogrešno poslato"}))
ok(c.post(f"/mentorstva/{mid}/poruke/obrisi", headers=M, json={"ids": [dm["id"]], "za_sve": True}), 403)   # tuđu za sve ne može
ok(c.post(f"/mentorstva/{mid}/poruke/obrisi", headers=U, json={"ids": [dm["id"]], "za_sve": True}))
assert "Pogrešno poslato" not in [x["tekst"] for x in ok(c.get(f"/mentorstva/{mid}/poruke", headers=M))]
ok(c.get(f"/mentorstva/{ms['id']}/poruke", headers=U))   # završeno, ali otključano mentorstvo i dalje ima razgovor
ok(c.post(f"/mentorstva/{ms['id']}/poruke", headers=M, json={"tekst": "Još nešto"}), 409)   # samo za čitanje
for h in (U, M):   # završeno mentorstvo nije u Porukama, aktivno jeste
    rm = [x for x in ok(c.get("/razgovori", headers=h))["stavke"] if x["tip"] == "mentor"]
    assert [x["id"] for x in rm] == [ms2["id"]] and rm[0]["ja_mentor"] == (h is M), rm   # mentoru piše Učenik, učeniku Mentor
# radionica: mentor pravi, učenik se prijavljuje, ocena tek posle održane
rad = ok(c.post("/radionice", headers=M, json={"oblast": "it", "naslov": "Uvod u Python", "nivo": "pocetni", "vreme": "2026-12-20T18:00:00+01:00"}))
ok(c.post("/radionice", headers=U, json={"oblast": "it", "naslov": "Moja", "nivo": "pocetni", "vreme": "2026-12-20T18:00:00+01:00"}), 403)
# kapacitet do 50; link i uputstvo vide samo prijavljeni
ok(c.post("/radionice", headers=M, json={"oblast": "it", "naslov": "Prevelika", "nivo": "pocetni", "vreme": "2026-12-20T18:00:00+01:00", "max_ucesnika": 51}), 422)
r20 = ok(c.post("/radionice", headers=M, json={"oblast": "it", "naslov": "Velika grupa", "nivo": "pocetni", "vreme": "2026-12-20T18:00:00+01:00",
                                               "max_ucesnika": 20, "link": "https://meet.google.com/x", "uputstvo": "Ponesi laptop"}))
assert r20["max_ucesnika"] == 20 and r20["uputstvo"] == "Ponesi laptop"
g = next(x for x in ok(c.get("/radionice", headers=U)) if x["id"] == r20["id"]); assert g["link"] is None and g["uputstvo"] is None
r = ok(c.post(f"/radionice/{r20['id']}/prijava", headers=U)); assert r["uputstvo"] == "Ponesi laptop" and r["link"] and r["broj_ucesnika"] == 1
ok(c.delete(f"/radionice/{r20['id']}/prijava", headers=U))
r = ok(c.post(f"/radionice/{rad['id']}/prijava", headers=U)); assert r["prijavljen"]
ok(c.post(f"/radionice/{rad['id']}/ocena", headers=U, json={"zvezdice": 5}), 409)
ok(c.post(f"/radionice/{rad['id']}/odrzana", headers=U), 403)
r = ok(c.post(f"/radionice/{rad['id']}/odrzana", headers=M)); assert r["status"] == "odrzana" and r["moja"]
r = ok(c.post(f"/radionice/{rad['id']}/ocena", headers=U, json={"zvezdice": 5})); assert r["ocenjeno"]
# izmena radionice: samo njen mentor, ne posle održane, mesta ne ispod broja prijavljenih
izmena = {"oblast": "it", "naslov": "Velika grupa 2", "nivo": "srednji", "vreme": "2026-12-22T19:00:00+01:00", "max_ucesnika": 1, "link": "https://zoom.us/y", "uputstvo": "Novo"}
ok(c.patch(f"/radionice/{r20['id']}", headers=U, json=izmena), 403)
r = ok(c.patch(f"/radionice/{r20['id']}", headers=M, json=izmena))
assert r["naslov"] == "Velika grupa 2" and r["link"] == "https://zoom.us/y" and r["max_ucesnika"] == 1 and r["status"] == "otvorena", r
r = ok(c.post(f"/radionice/{r20['id']}/prijava", headers=U)); assert r["status"] == "popunjena"
ok(c.patch(f"/radionice/{r20['id']}", headers=M, json={**izmena, "max_ucesnika": 0}), 422)
r = ok(c.patch(f"/radionice/{r20['id']}", headers=M, json={**izmena, "max_ucesnika": 5})); assert r["status"] == "otvorena"
ok(c.delete(f"/radionice/{r20['id']}/prijava", headers=U))
ok(c.patch(f"/radionice/{rad['id']}", headers=M, json=izmena), 409)
st = ok(c.get("/auth/ja", headers=M))["statistika"]
# dokazi 50 + 30, čas koji je učenik potvrdio 20, brz odgovor 5, radionica (1 ocena) 10, ocena 5★ 20;
# isti učenik je ocenio 3 puta (2 mentorstva + radionica), a broji se jednom, poslednjom ocenom
assert st["poeni"] == 50 + 30 + 20 + 5 + 10 + 20 and st["broj_ocena"] == 1 and not st["dokazan_ocenama"], st
prof = ok(c.get(f"/mentori/{code}"))
assert prof["statistika"]["prosek"] is None and prof["pohvale"] == {} and prof["komentari"] == [], prof
# još dva različita učenika ocene → prosek, pohvale i komentari se vide; 3 ocene sa prosekom 4+ = dokazan ocenama
for i, (zv, kom) in enumerate([(4, "super"), (5, "")]):
    _, tj = reg(f"ocenjivac{i}@x.rs", f"Ocena{i}")
    with main.SessionLocal() as db:
        db.add(main.models.Ocena(ucenik_id=db.query(main.models.User).filter_by(anon_code=tj["anon_code"]).one().id,
                                 mentor_id=db.query(main.models.User).filter_by(anon_code=code).one().id,
                                 grupa_id=ms["id"], zvezdice=zv, pohvale="Jasno objašnjava", komentar=kom)); db.commit()
prof = ok(c.get(f"/mentori/{code}"))
assert prof["anon_code"] == code and "ime" not in prof and prof["broj_casova"] == 2 and prof["statistika"]["prosek"] is not None, prof
assert prof["pohvale"] == {"Jasno objašnjava": 2} and prof["komentari"] == ["super"] and prof["statistika"]["dokazan_ocenama"], prof
with main.SessionLocal() as db:   # nazad na stanje bez tih ocena, da ostatak testa ostane isti
    db.query(main.models.Ocena).filter(main.models.Ocena.zvezdice.in_([4, 5]), main.models.Ocena.komentar != "x",
                                       main.models.Ocena.ucenik_id.in_(db.query(main.models.User.id).filter(main.models.User.ime.like("Ocena%")))).delete(synchronize_session=False); db.commit()
ok(c.get(f"/mentori/{uj['anon_code']}"), 404)   # učenik koji ne predaje nema profil mentora
ok(c.get("/mentori/M-NEMA"), 404)
js = ok(c.get("/javno/statistika")); assert js["mentora"] == 1 and js["casova"] == 3 and js["radionica"] == 2, js
# ---------- moderacija ----------
ok(c.get("/admin/korisnici", headers=U), 403)
ok(c.post("/prijave", headers=U, json={"anon_code": mj["anon_code"], "gde": "kartica mentora", "razlog": "neprijatan"}))
ok(c.post("/prijave", headers=U, json={"anon_code": mj["anon_code"], "razlog": "opet"}), 409)
ok(c.post("/prijave", headers=U, json={"anon_code": uj["anon_code"], "razlog": "sebe"}), 400)
pr = ok(c.get("/admin/prijave", headers=A)); assert len(pr) == 1 and pr[0]["korisnik"]["ime"] == "Mila" and pr[0]["prijavio_code"] == uj["anon_code"]
ast = ok(c.get("/admin/statistika", headers=A)); assert ast["otvorenih_prijava"] == 1 and ast["korisnika"] >= 3, ast
lista = ok(c.get("/admin/korisnici?q=uros", headers=A)); assert [k["ime"] for k in lista] == ["Uros"]
# admin postavlja Urosa za moderatora; moderator ne može da banuje admina ni da postavlja uloge
ok(c.put(f"/admin/korisnici/{uj['id']}/uloga", headers=A, json={"uloga": "moderator"}))
assert ok(c.get("/auth/ja", headers=U))["uloga"] == "moderator"
ok(c.post(f"/admin/korisnici/{aj['id']}/ban", headers=U, json={"dana": 3, "razlog": "test"}), 403)
ok(c.put(f"/admin/korisnici/{mj['id']}/uloga", headers=U, json={"uloga": "moderator"}), 403)
ok(c.post(f"/admin/korisnici/{uj['id']}/ban", headers=U, json={"razlog": "sebe"}), 400)
# moderator banuje Milu na 7 dana: odjavljena, ne vidi se među mentorima, ne može da se prijavi
k = ok(c.post(f"/admin/korisnici/{mj['id']}/ban", headers=U, json={"dana": 7, "razlog": "neprijatna poruka"}))
assert k["banovan"] and k["broj_prijava"] == 1
ok(c.get("/auth/ja", headers=M), 401)
r = c.post("/auth/prijava", json={"email": "mentor@x.rs", "password": "lozinka123"})
assert r.status_code == 403 and "blokiran" in r.text and "neprijatna poruka" in r.text, r.text
assert ok(c.get("/mentori?oblast=it")) == []
assert ok(c.get("/radionice")) == []
assert ok(c.get("/admin/prijave", headers=A)) == []   # prijava rešena banom
ok(c.post("/mentorstva", headers=U, json={"mentor_code": mj["anon_code"], "oblast": "it"}), 404)
k = ok(c.delete(f"/admin/korisnici/{mj['id']}/ban", headers=U)); assert not k["banovan"]
r = ok(c.post("/auth/prijava", json={"email": "mentor@x.rs", "password": "lozinka123"})); M = {"Authorization": "Bearer " + r["token"]}
assert len(ok(c.get("/mentori?oblast=it"))) == 1
log = ok(c.get("/admin/dnevnik", headers=A)); assert [x["akcija"] for x in log][:5] == ["skinut_ban", "ban", "uloga", "uklonjen_iz_arhive", "sertifikat"], [x["akcija"] for x in log]
rad2 = ok(c.post("/radionice", headers=M, json={"oblast": "it", "naslov": "Za brisanje", "nivo": "pocetni", "vreme": "2026-12-21T18:00:00+01:00"}))
ok(c.delete(f"/admin/radionice/{rad2['id']}", headers=U))
assert all(r["id"] != rad2["id"] for r in ok(c.get("/radionice")))

# ---------- kursevi i obaveštenja ----------
P, _ = reg("python@x.rs", "Pera")      # uči IT, tema Python
R, _ = reg("cpp@x.rs", "Rada")         # uči IT, tema C++ — ne poklapa se sa kursom o Pythonu
D, _ = reg("dizajn@x.rs", "Dara")      # uči samo dizajn
ok(c.put("/anketa", headers=P, json={"vestine": [{"oblast": "it", "uloga": "uci", "nivo": "pocetni", "teme": "Python, Baze podataka"}], "profil": {"stilovi": ["prakticni"]}}))
ok(c.put("/anketa", headers=R, json={"vestine": [{"oblast": "it", "uloga": "uci", "nivo": "pocetni", "teme": "C++ i algoritmi"}], "profil": {"stilovi": ["brz"]}}))
ok(c.put("/anketa", headers=D, json={"vestine": [{"oblast": "dizajn", "uloga": "uci", "nivo": "pocetni"}], "profil": {"stilovi": ["vizuelni"]}}))
# tabla mentora: signal učenika sa istom temom (Python) ide ispred novijeg bez nje
ja = ok(c.get("/auth/ja", headers=M))
ok(c.put("/anketa", headers=M, json={"vestine": [{"oblast": v["oblast"]["slug"], "uloga": v["uloga"], "nivo": v["nivo"], "teme": "Python, Web" if v["oblast"]["slug"] == "it" and v["uloga"] == "predaje" else v["teme"]} for v in ja["vestine"]],
                                       "profil": {"stilovi": ja["profil"]["stil"].split(",")}}))
assert all(v["verifikacija"] == "potvrdjena" for v in ok(c.get("/auth/ja", headers=M))["vestine"] if v["oblast"]["slug"] == "it" and v["uloga"] == "predaje")
s_p = ok(c.post("/signali", headers=P, json={"oblast": "it", "naslov": "Petlje u Pythonu", "teme": ["Python"], "nivo": "pocetni"}))
s_r = ok(c.post("/signali", headers=R, json={"oblast": "it", "naslov": "Pokazivači u C++", "teme": ["C++"], "nivo": "pocetni"}))
ok(c.put("/auth/ja/mod", headers=M, json={"mod": "mentor"}))
tabla = [x for x in ok(c.get("/signali/tabla", headers=M)) if x["id"] in (s_p["id"], s_r["id"])]
# mentor zna Python, pa vidi samo signal sa Pythonom; C++ ne prolazi filter
assert [x["id"] for x in tabla] == [s_p["id"]] and tabla[0]["iste_teme"] == ["python"], tabla
assert main.iste_teme("Python, web ", "python,C++") == {"python"} and main.iste_teme("", None) == set()
kurs_body = {"oblast": "it", "naslov": "Python od nule", "opis": "6 lekcija", "nivo": "pocetni", "teme": ["Python"],
             "stilovi": ["prakticni"], "trajanje": "6 lekcija", "link": "https://drive.google.com/x", "vodic": "  1. Instaliraj Python  "}
ok(c.post("/kursevi", headers=P, json=kurs_body), 403)                       # nije mentor
ok(c.post("/kursevi", headers=M, json={**kurs_body, "oblast": "sport"}), 403)  # nepotvrđena oblast
for h in (M, U):   # obaveštenja o mentorstvu/terminima iz ranijeg dela testa
    ok(c.post("/obavestenja/procitana", headers=h))
k = ok(c.post("/kursevi", headers=M, json=kurs_body))
# obaveštenje: Pera (ista tema) i Uros (uči IT bez užih tema) — ne Rada (druga tema), ne Dara (druga oblast), ne mentor
assert k["obavesteno"] == 2 and k["moj"] and k["link"], k
ob = ok(c.get("/obavestenja", headers=P)); assert ob["neprocitano"] == 1 and ob["stavke"][0]["kurs_id"] == k["id"], ob
assert "Python" in ob["stavke"][0]["tekst"] and "tvoj stil" in ob["stavke"][0]["tekst"], ob
assert ok(c.get("/obavestenja", headers=R))["neprocitano"] == 0
assert ok(c.get("/obavestenja", headers=D))["neprocitano"] == 0
assert ok(c.get("/obavestenja", headers=M))["neprocitano"] == 0
assert ok(c.get("/obavestenja", headers=U))["neprocitano"] == 1
ok(c.post("/obavestenja/procitana", headers=P))
assert ok(c.get("/obavestenja", headers=P))["neprocitano"] == 0
ok(c.get("/obavestenja"), 401)
# izmena kursa: samo autor, bez novih obaveštenja
ok(c.patch(f"/kursevi/{k['id']}", headers=P, json=kurs_body), 403)
r = ok(c.patch(f"/kursevi/{k['id']}", headers=M, json={**kurs_body, "naslov": "Python od nule, 2. izdanje", "teme": ["Python", "Web"], "link": None}))
assert r["naslov"] == "Python od nule, 2. izdanje" and r["teme"] == ["Python", "Web"] and r["link"] is None and r["moj"], r
ok(c.patch(f"/kursevi/{k['id']}", headers=M, json={**kurs_body, "oblast": "sport"}), 403)
assert ok(c.get("/obavestenja", headers=P))["neprocitano"] == 0
ok(c.patch(f"/kursevi/{k['id']}", headers=M, json={**kurs_body}))   # vrati link za proveru ispod
# lista: za_tebe i link samo upisanima
lk = ok(c.get("/kursevi", headers=P)); assert lk[0]["za_tebe"][:1] == ["Python"] and lk[0]["link"] is None, lk
assert ok(c.get("/kursevi", headers=R))[0]["za_tebe"] == []
assert ok(c.get("/kursevi"))[0]["za_tebe"] == [] and ok(c.get("/kursevi?oblast=dizajn")) == []
# pisani vodič i prilozi: vide ih svi; dodaje ih samo autor; samo pravi .pdf i .pptx
assert lk[0]["vodic"] == "1. Instaliraj Python" and lk[0]["potvrdjen"] and lk[0]["mentor_poeni"] > 0 and lk[0]["fajlovi"] == []
PDF = b"%PDF-1.4 test"
ok(c.post(f"/kursevi/{k['id']}/fajlovi?naziv=a.pdf", headers=P, content=PDF), 403)
ok(c.post(f"/kursevi/{k['id']}/fajlovi?naziv=a.docx", headers=M, content=b"PK\x03\x04x"), 422)
ok(c.post(f"/kursevi/{k['id']}/fajlovi?naziv=lazni.pdf", headers=M, content=b"<html>"), 422)
ok(c.post(f"/kursevi/{k['id']}/fajlovi?naziv=veliki.pdf", headers=M, content=b"%PDF" + b"0" * (10 * 1024 * 1024)), 413)
r = ok(c.post(f"/kursevi/{k['id']}/fajlovi?naziv=Uvod u Python.pdf", headers=M, content=PDF))
ok(c.post(f"/kursevi/{k['id']}/fajlovi?naziv=../../slajdovi.pptx", headers=M, content=b"PK\x03\x04slajdovi"))
f1, f2 = ok(c.get("/kursevi"))[0]["fajlovi"]
assert (f1["naziv"], f1["tip"], f1["velicina"]) == ("Uvod u Python.pdf", "pdf", len(PDF)) and f2["naziv"] == "slajdovi.pptx", (f1, f2)
d = c.get(f"/kursevi/fajlovi/{f1['id']}"); assert d.content == PDF and d.headers["content-type"] == "application/pdf" and d.headers["content-disposition"].startswith("inline")
assert c.get(f"/kursevi/fajlovi/{f2['id']}").headers["content-disposition"].startswith("attachment")
ok(c.delete(f"/kursevi/fajlovi/{f2['id']}", headers=P), 403)
r = ok(c.delete(f"/kursevi/fajlovi/{f2['id']}", headers=M)); assert [f["id"] for f in r["fajlovi"]] == [f1["id"]]
r = ok(c.post(f"/kursevi/{k['id']}/upis", headers=P)); assert r["upisan"] and r["link"] and r["broj_upisanih"] == 1
ok(c.post(f"/kursevi/{k['id']}/upis", headers=M), 400)
r = ok(c.delete(f"/kursevi/{k['id']}/upis", headers=P)); assert not r["upisan"] and r["link"] is None
# uklanjanje: tuđi kurs ne može, moderator može (u dnevnik), obaveštenja nestaju
ok(c.delete(f"/kursevi/{k['id']}", headers=R), 403)
ok(c.delete(f"/kursevi/{k['id']}", headers=U))
assert ok(c.get("/kursevi")) == [] and ok(c.get("/obavestenja", headers=P))["stavke"] == []
assert ok(c.get("/admin/dnevnik", headers=A))[0]["akcija"] == "uklonjen_kurs"
ok(c.post(f"/kursevi/{k['id']}/upis", headers=P), 404)

# ---------- prijatelji i razgovori ----------
pera_code = ok(c.get("/auth/ja", headers=P))["anon_code"]
rada_code = ok(c.get("/auth/ja", headers=R))["anon_code"]
u = ok(c.get(f"/korisnici/{pera_code}")); assert u["anon_code"] == pera_code and "email" not in u and "ime" not in u   # mali javni profil: samo šifra i oblasti
ok(c.get("/korisnici/NEMA-1"), 404)
ok(c.post("/prijatelji", headers=R, json={"code": "NEMA-1"}), 404)                 # nepostojeća šifra
ok(c.post("/prijatelji", headers=R, json={"code": rada_code}), 404)                # sebi ne može
z = ok(c.post("/prijatelji", headers=R, json={"code": pera_code})); assert z["status"] == "ceka" and z["smer"] == "poslat" and z["code"] == pera_code
ob_p = ok(c.get("/obavestenja", headers=P))["stavke"]; assert ob_p[0]["tip"] == "prijatelj" and rada_code in ob_p[0]["tekst"] and ob_p[0]["procitano"] is False, ob_p
assert not any(o["tip"] == "prijatelj" for o in ok(c.get("/obavestenja", headers=R))["stavke"])   # pošiljaocu ne stiže
ok(c.post("/prijatelji", headers=R, json={"code": pera_code}), 409)                # zahtev već poslat
ok(c.post("/prijatelji", headers=P, json={"code": rada_code}), 409)                # obrnut zahtev: treba prihvatiti
assert z["ime"] is None and all(p["ime"] is None for p in ok(c.get("/prijatelji", headers=P)))   # dok zahtev čeka, ime se ne vidi
assert ok(c.get("/prijatelji", headers=P))[0]["smer"] == "primljen" and ok(c.get("/prijatelji", headers=P))[0]["code"] == rada_code
ok(c.get(f"/prijatelji/{z['id']}/poruke", headers=R), 409)                         # pre prihvatanja nema razgovora
ok(c.post(f"/prijatelji/{z['id']}/prihvati", headers=R), 409)                      # prihvata samo primalac
ok(c.post(f"/prijatelji/{z['id']}/prihvati", headers=D), 404)
r = ok(c.post(f"/prijatelji/{z['id']}/prihvati", headers=P)); assert r["status"] == "prihvaceno" and r["ime"]   # posle prihvatanja vidi se pravo ime
ok(c.post(f"/prijatelji/{z['id']}/poruke", headers=D, json={"tekst": "Ćao"}), 404)  # tuđa veza nije vidljiva
ok(c.post(f"/prijatelji/{z['id']}/poruke", headers=R, json={"tekst": "  Hoćeš da učimo za test?  "}))
assert ok(c.get("/prijatelji", headers=P))[0]["neprocitano"] == 1
zv = [o for o in ok(c.get("/obavestenja", headers=P))["stavke"] if o["tip"] == "poruka" and o["prijateljstvo_id"] == z["id"]]
assert len(zv) == 1 and not zv[0]["procitano"] and "Hoćeš da učimo za test?" in zv[0]["tekst"] and rada_code in zv[0]["tekst"] and "Rada" in zv[0]["tekst"], zv   # prijatelj: i ime
ok(c.post(f"/prijatelji/{z['id']}/poruke", headers=R, json={"tekst": "x" * 200}))          # druga poruka: isto obaveštenje, novi pregled
zv = [o for o in ok(c.get("/obavestenja", headers=P))["stavke"] if o["tip"] == "poruka" and o["prijateljstvo_id"] == z["id"]]
assert len(zv) == 1 and "x" * 119 + "…" in zv[0]["tekst"] and "Hoćeš" not in zv[0]["tekst"], zv
assert not [o for o in ok(c.get("/obavestenja", headers=R))["stavke"] if o["prijateljstvo_id"] == z["id"]]   # pošiljaocu ništa
por = ok(c.get(f"/prijatelji/{z['id']}/poruke", headers=P)); assert por[-2]["tekst"] == "Hoćeš da učimo za test?" and not por[-1]["moja"]
assert ok(c.get("/prijatelji", headers=P))[0]["neprocitano"] == 0                  # otvaranje označava pročitano
assert not [o for o in ok(c.get("/obavestenja", headers=P))["stavke"] if o["prijateljstvo_id"] == z["id"]]   # i nestaje iz zvonca
ok(c.post(f"/prijatelji/{z['id']}/poruke", headers=P, json={"tekst": "   "}), 400)
ok(c.post(f"/prijatelji/{z['id']}/poruke", headers=P, json={"tekst": "Može u utorak"}))
dp = ok(c.post(f"/prijatelji/{z['id']}/poruke", headers=P, json={"tekst": "Greška u poruci"}))
B = f"/prijatelji/{z['id']}/poruke"
ok(c.post(B + "/obrisi", headers=R, json={"ids": [dp["id"]], "za_sve": True}), 403)       # tuđu za sve ne može
ok(c.post(B + "/obrisi", headers=D, json={"ids": [dp["id"]]}), 404)                       # tuđ razgovor
ok(c.post(B + "/obrisi", headers=R, json={"ids": []}), 422)
ok(c.post(B + "/obrisi", headers=R, json={"ids": [dp["id"], 999999]}), 404)              # nepostojeća u izboru → ništa
# prijava poruke: samo tuđe, jednom, tekst ostaje kao dokaz i posle brisanja za sve
ok(c.post(B + f"/{dp['id']}/prijavi", headers=P, json={"razlog": "svoja"}), 400)
ok(c.post(B + f"/{dp['id']}/prijavi", headers=D, json={"razlog": "tuđ razgovor"}), 404)
ok(c.post(B + f"/{dp['id']}/prijavi", headers=R, json={"razlog": "x"}), 422)
ok(c.post(B + f"/{dp['id']}/prijavi", headers=R, json={"razlog": "Uvredljivo"}))
ok(c.post(B + f"/{dp['id']}/prijavi", headers=R, json={"razlog": "Uvredljivo"}), 409)
pr_p = next(x for x in ok(c.get("/admin/prijave", headers=A)) if x["gde"] == f"poruka #{dp['id']} (prijatelj)")
assert pr_p["dokaz"] == "Greška u poruci" and pr_p["korisnik"]["anon_code"] == pera_code and pr_p["prijavio_code"] == rada_code, pr_p
# tuđa poruka samo za mene: Rada je više ne vidi, Pera i dalje vidi
ok(c.post(B + "/obrisi", headers=R, json={"ids": [dp["id"]]}))
ok(c.post(B + "/obrisi", headers=R, json={"ids": [dp["id"]]}))                            # ponovo: bez greške
assert "Greška u poruci" not in [x["tekst"] for x in ok(c.get(B, headers=R))]
assert "Greška u poruci" in [x["tekst"] for x in ok(c.get(B, headers=P))]
# više poruka odjednom, za sve (samo svoje)
d1 = ok(c.post(B, headers=P, json={"tekst": "Prva"})); d2 = ok(c.post(B, headers=P, json={"tekst": "Druga"}))
zv_r = lambda: [o for o in ok(c.get("/obavestenja", headers=R))["stavke"] if o["tip"] == "poruka" and o["prijateljstvo_id"] == z["id"]]
assert len(zv_r()) == 1 and "Druga" in zv_r()[0]["tekst"]
assert ok(c.post(B + "/obrisi", headers=P, json={"ids": [d1["id"], d2["id"], dp["id"]], "za_sve": True}))["obrisano"] == 3
assert zv_r() == []   # obrisane poruke nestaju i iz zvonca
assert not {"Prva", "Druga", "Greška u poruci"} & {x["tekst"] for x in ok(c.get(B, headers=P)) + ok(c.get(B, headers=R))}
assert any(x["dokaz"] == "Greška u poruci" for x in ok(c.get("/admin/prijave", headers=A)))   # dokaz ostaje posle brisanja za sve
rz = ok(c.get("/razgovori", headers=R))
pr = [x for x in rz["stavke"] if x["tip"] == "prijatelj"]
assert len(pr) == 1 and pr[0]["poslednja"] == "Može u utorak" and pr[0]["code"] == pera_code and pr[0]["naslov"] == "Prijatelj", rz
o1 = ok(c.post(B, headers=P, json={"tekst": "Ostaje"})); o2 = ok(c.post(B, headers=P, json={"tekst": "Briše se"}))
ok(c.post(B + "/obrisi", headers=P, json={"ids": [o2["id"]], "za_sve": True}))
assert len(zv_r()) == 1 and "Ostaje" in zv_r()[0]["tekst"] and "Briše" not in zv_r()[0]["tekst"], zv_r()   # pokazuje preostalu
ok(c.post(B + "/obrisi", headers=P, json={"ids": [o1["id"]], "za_sve": True}))
assert all("email" not in x and (x["ime"] is None or x["status"] == "prihvaceno") for x in ok(c.get("/prijatelji", headers=R)))   # ime samo prihvaćenom prijatelju, mejl nikad
ok(c.delete(f"/prijatelji/{z['id']}", headers=D), 404)
ok(c.delete(f"/prijatelji/{z['id']}", headers=R))
assert ok(c.get("/prijatelji", headers=P)) == [] and not [x for x in ok(c.get("/razgovori", headers=P))["stavke"] if x["tip"] == "prijatelj"]
# odbijanje primljenog zahteva
z2 = ok(c.post("/prijatelji", headers=D, json={"code": rada_code}))
ok(c.delete(f"/prijatelji/{z2['id']}", headers=R))
assert ok(c.get("/prijatelji", headers=D)) == []
# razgovori mentora: otključano mentorstvo ulazi u listu, sa tipom "mentor"


# vrati mentoru bez užih tema, jer sledeći test (signali = oznake) to pretpostavlja
ja_m = ok(c.get("/auth/ja", headers=M))
ok(c.put("/anketa", headers=M, json={"vestine": [{"oblast": v["oblast"]["slug"], "uloga": v["uloga"], "nivo": v["nivo"], "teme": ""} for v in ja_m["vestine"]],
                                       "profil": {"stilovi": ja_m["profil"]["stil"].split(",")}}))
# ---------- anketa = veštine, signal = oznake ----------
Z, zj = reg("zna@x.rs", "Zoran")
ok(c.put("/anketa", headers=Z, json={"vestine": [{"oblast": "it", "uloga": "zna", "nivo": "srednji", "teme": "React / Web Dev"}], "profil": {"stilovi": ["prakticni"]}}))
ok(c.post("/signali", headers=Z, json={"oblast": "it", "nivo": "pocetni"}), 422)               # ni oznake ni teksta
ok(c.put("/auth/ja/mod", headers=M, json={"mod": "mentor"}))
pre = len(ok(c.get("/obavestenja", headers=M))["stavke"])
s_py = ok(c.post("/signali", headers=Z, json={"oblast": "it", "teme": ["Python"], "opis": "Znam HTML i JS, hoću backend u Pythonu", "nivo": "pocetni"}))
assert s_py["teme"] == ["Python"] and s_py["naslov"] == "Python" and s_py["autor_vestine"] == ["React / Web Dev"], s_py
assert len(ok(c.get("/obavestenja", headers=M))["stavke"]) == pre + 1          # mentor IT (bez užih tema) dobija obaveštenje
s_cpp = ok(c.post("/signali", headers=Z, json={"oblast": "it", "teme": ["C++ i algoritmi"], "nivo": "pocetni"}))
assert {s_py["id"], s_cpp["id"]} <= {s["id"] for s in ok(c.get("/signali/tabla", headers=M))}
# mentor u anketi navede da zna Python → vidi samo signale sa Pythonom (i one bez oznaka)
ja_m = ok(c.get("/auth/ja", headers=M))
ostale = [{"oblast": v["oblast"]["slug"], "uloga": v["uloga"], "nivo": v["nivo"], "teme": v["teme"]} for v in ja_m["vestine"] if v["uloga"] == "predaje"]
ok(c.put("/anketa", headers=M, json={"vestine": ostale + [{"oblast": "it", "uloga": "zna", "nivo": "napredni", "teme": "Python"}], "profil": {"stilovi": ["korak"]}}))
ids = {s["id"] for s in ok(c.get("/signali/tabla", headers=M))}
assert s_py["id"] in ids and s_cpp["id"] not in ids, ids
# kurs: obaveštenje ide po oznakama iz signala (Zoran nema 'uci' u anketi)
k2 = ok(c.post("/kursevi", headers=M, json={"oblast": "it", "naslov": "Backend u Pythonu", "nivo": "pocetni", "teme": ["Python"]}))
ob = ok(c.get("/obavestenja", headers=Z))["stavke"]
assert any(o["kurs_id"] == k2["id"] and "Python" in o["tekst"] for o in ob), ob
assert ok(c.get("/kursevi", headers=Z))[0]["za_tebe"][:1] == ["Python"]

# ---------- nov mentor: bez dokaza i bez dobrih ocena najviše 2 učenika istovremeno ----------
NM, nmj = reg("novmentor@x.rs", "Novi")
ok(c.put("/anketa", headers=NM, json={"vestine": [{"oblast": "it", "uloga": "predaje", "nivo": "srednji"}], "profil": {"stilovi": ["korak"]}}))
assert ok(c.get("/auth/ja", headers=NM))["statistika"]["nov"]
ok(c.post("/kursevi", headers=NM, json={**kurs_body, "oblast": "it"}), 403)          # kurs tek uz dokaz ili 3 dobre ocene
ucenici_nm = [reg(f"nmu{i}@x.rs", f"Nmu{i}")[0] for i in range(4)]
sigs = [ok(c.post("/signali", headers=h, json={"oblast": "it", "naslov": f"Pomoć {i}", "nivo": "pocetni"})) for i, h in enumerate(ucenici_nm[:3])]
ok(c.put("/auth/ja/mod", headers=NM, json={"mod": "mentor"}))
tabla_nm = [x["id"] for x in ok(c.get("/signali/tabla", headers=NM))]
assert all(x["id"] in tabla_nm for x in sigs)                                       # signali stižu i bez dokaza
ok(c.post(f"/signali/{sigs[0]['id']}/prihvati", headers=NM)); ok(c.post(f"/signali/{sigs[1]['id']}/prihvati", headers=NM))
r = c.post(f"/signali/{sigs[2]['id']}/prihvati", headers=NM); assert r.status_code == 409 and "najviše 2" in r.json()["detail"], r.text
zah = ok(c.post("/mentorstva", headers=ucenici_nm[3], json={"mentor_code": nmj["anon_code"], "oblast": "it"}))   # zahtev učenika
ok(c.post(f"/mentorstva/{zah['id']}/prihvati", headers=NM), 409)                    # i ovde važi ograničenje
prvo = next(m for m in ok(c.get("/mentorstva", headers=NM)) if m["moja_uloga"] == "mentor" and m["mentor_prihvatio"])
ok(c.post(f"/mentorstva/{prvo['id']}/odbij", headers=NM))                           # oslobodi se mesto
ok(c.post(f"/mentorstva/{zah['id']}/prihvati", headers=NM))
print("istorija:", [(x["tekst"], x["poeni"]) for x in st["istorija"]])
print("pravila:", ok(c.get("/poeni")))
# anketa „Još ne znam ništa“: učenik bez ijedne veštine, samo stil učenja
N, _ = reg("nula@x.rs", "Nula")
j = ok(c.put("/anketa", headers=N, json={"vestine": [], "profil": {"stilovi": ["korak"]}}))
assert j["vestine"] == [] and j["profil"], j
ok(c.post("/signali", headers=N, json={"oblast": "it", "opis": "Ne znam ništa o programiranju, odakle da počnem?", "nivo": "pocetni"}))
# radionica od više sličnih signala: mentor poziva autore, signal se rešava kad se prijave
G1, _ = reg("grupa1@x.rs", "Gaga"); G2, _ = reg("grupa2@x.rs", "Goran")
g1 = ok(c.post("/signali", headers=G1, json={"oblast": "it", "teme": ["Python"], "opis": "Rekurzija mi nije jasna", "nivo": "pocetni"}))
g2 = ok(c.post("/signali", headers=G2, json={"oblast": "it", "teme": ["Python"], "opis": "Ne razumem rekurziju", "nivo": "pocetni"}))
gc = ok(c.post("/signali", headers=G2, json={"oblast": "it", "teme": ["C++"], "opis": "Pokazivači", "nivo": "pocetni"}))
telo = {"oblast": "it", "naslov": "Rekurzija u Pythonu", "nivo": "pocetni", "vreme": "2027-01-10T18:00:00+01:00", "max_ucesnika": 6}
ok(c.post("/radionice", headers=M, json={**telo, "signali": [g1["id"], gc["id"]]}), 409)   # C++ signal mentor ne zna
assert ok(c.get("/signali/moji", headers=G1))[0]["grupa_id"] is None                       # odbijeno je sve ili ništa
gr = ok(c.post("/radionice", headers=M, json={**telo, "signali": [g1["id"], g2["id"]]}))
ob = ok(c.get("/obavestenja", headers=G1))["stavke"][0]
assert ob["tip"] == "radionica" and ob["grupa_id"] == gr["id"] and "Rekurzija u Pythonu" in ob["tekst"], ob
moj = ok(c.get("/signali/moji", headers=G1))[0]; assert moj["grupa_id"] == gr["id"] and moj["status"] == "otvoren", moj
w = next(x for x in ok(c.get("/radionice", headers=G1)) if x["id"] == gr["id"]); assert w["za_moj_signal"] and not w["prijavljen"]
assert not next(x for x in ok(c.get("/radionice", headers=U)) if x["id"] == gr["id"])["za_moj_signal"]
ok(c.post(f"/radionice/{gr['id']}/prijava", headers=G1))
assert ok(c.get("/signali/moji", headers=G1))[0]["status"] == "preuzet"
ok(c.delete(f"/radionice/{gr['id']}/prijava", headers=G1))
assert ok(c.get("/signali/moji", headers=G1))[0]["status"] == "otvoren"
ok(c.post(f"/radionice/{gr['id']}/prijava", headers=G1))
ok(c.post(f"/signali/{g2['id']}/otkazi", headers=G2))
ok(c.post("/radionice", headers=M, json={**telo, "signali": [g2["id"]]}), 409)            # otkazan signal
# razgovor grupe: piše svaki član, vide se šifre i ko je mentor; ko nije član ne vidi ništa
ok(c.post(f"/grupe/{gr['id']}/poruke", headers=G1, json={"tekst": "Zdravo svima!"}))
ok(c.post(f"/grupe/{gr['id']}/poruke", headers=M, json={"tekst": "Ponesite laptop."}))
p1 = ok(c.get(f"/grupe/{gr['id']}/poruke", headers=G1))
assert [x["tekst"] for x in p1] == ["Zdravo svima!", "Ponesite laptop."] and p1[0]["moja"] and p1[1]["autor"].startswith("Mentor M-"), p1
assert not ok(c.get(f"/grupe/{gr['id']}/poruke", headers=M))[0]["autor"].startswith("Mentor"), "učenik nije mentor"
ok(c.get(f"/grupe/{gr['id']}/poruke", headers=U), 404)
cl = ok(c.get(f"/grupe/{gr['id']}/clanovi", headers=G1))                 # članovi: mentor prvi, samo šifre, ja označen
assert cl[0]["uloga"] == "mentor" and any(x["ja"] for x in cl) and all(set(x) == {"code", "uloga", "ja", "ime"} and "email" not in x for x in cl), cl
assert all(x["ime"] is None for x in cl), "ime samo prijateljima, a G1 ovde nema prijatelja"
ok(c.get(f"/grupe/{gr['id']}/clanovi", headers=U), 404)                  # ko nije član ne vidi spisak
ok(c.post(f"/grupe/{gr['id']}/poruke", headers=U, json={"tekst": "upad"}), 404)
ok(c.get(f"/grupe/{ms['id']}/poruke", headers=U), 404)   # mentorstvo ima svoje rute (otključavanje)
rz = ok(c.get("/razgovori", headers=G1))["stavke"]
assert any(x["tip"] == "grupa" and x["id"] == gr["id"] and x["vrsta"] == "radionica" and x["clanova"] == 2 for x in rz), rz
ob = [o for o in ok(c.get("/obavestenja", headers=M))["stavke"] if o["tip"] == "poruka" and o["grupa_id"] == gr["id"]]
assert ob == [], ob   # mentor je već otvorio razgovor, pa obaveštenje nestaje
# moje grupe: sve vrste na jednom mestu, sa mojom ulogom
mg = ok(c.get("/grupe/moje", headers=G1)); assert [(x["tip"], x["uloga"]) for x in mg] == [("radionica", "ucenik")] and mg[0]["razgovor"], mg
mgm = ok(c.get("/grupe/moje", headers=M)); assert {x["tip"] for x in mgm} == {"mentorstvo", "radionica", "kurs"} and all(x["uloga"] == "mentor" for x in mgm), mgm
mgu = ok(c.get("/grupe/moje", headers=U)); assert any(x["tip"] == "mentorstvo" and x["uloga"] == "ucenik" and x["drugi_code"] for x in mgu), mgu
# radionicu vodi samo mentor sa potvrđenom oblašću (isto pravilo kao kurs)
ok(c.post("/radionice", headers=M, json={**telo, "oblast": "sport"}), 403)
# zaboravljena lozinka: kod na email → nova lozinka, stare sesije prestaju da važe
r = ok(c.post("/auth/zaboravljena-lozinka", json={"email": "nema@x.rs"})); assert r["kod_poslat"] and "nema@x.rs" not in kodovi
ok(c.post("/auth/zaboravljena-lozinka", json={"email": "GRUPA1@x.rs"}))
ok(c.post("/auth/nova-lozinka", json={"email": "grupa1@x.rs", "kod": "000000" if kodovi["grupa1@x.rs"] != "000000" else "111111", "password": "novalozinka1"}), 400)
ok(c.post("/auth/nova-lozinka", json={"email": "grupa1@x.rs", "kod": kodovi["grupa1@x.rs"], "password": "kratka"}), 422)
t = ok(c.post("/auth/nova-lozinka", json={"email": "grupa1@x.rs", "kod": kodovi["grupa1@x.rs"], "password": "novalozinka1"}))
assert t["token"]
ok(c.get("/auth/ja", headers=G1), 401)                                    # stara sesija ne važi
ok(c.post("/auth/nova-lozinka", json={"email": "grupa1@x.rs", "kod": kodovi["grupa1@x.rs"], "password": "novalozinka2"}), 400)   # kod je jednokratan
ok(c.post("/auth/prijava", json={"email": "grupa1@x.rs", "password": "lozinka123"}), 401)
assert ok(c.post("/auth/prijava", json={"email": "grupa1@x.rs", "password": "novalozinka1"}))["token"]
# pogađanje lozinke: posle 10 pogrešnih za 15 min ni tačna lozinka ne prolazi
for _ in range(9):
    ok(c.post("/auth/prijava", json={"email": "grupa1@x.rs", "password": "pogresna1"}), 401)
ok(c.post("/auth/prijava", json={"email": "Grupa1@x.rs ", "password": "pogresna1"}), 401)   # isti nalog i sa velikim slovom
ok(c.post("/auth/prijava", json={"email": "grupa1@x.rs", "password": "novalozinka1"}), 429)
assert ok(c.post("/auth/prijava", json={"email": "novi@x.rs", "password": "lozinka456"}))["token"]   # drugi nalog radi
# najviše 5 otvorenih signala po nalogu (svaki obaveštava sve mentore iz oblasti)
otvoreni = sum(1 for s in ok(c.get("/signali/moji", headers=U)) if s["status"] == "otvoren")
for _ in range(5 - otvoreni):
    ok(c.post("/signali", headers=U, json={"oblast": "it", "naslov": "Još jedno pitanje", "nivo": "pocetni"}))
ok(c.post("/signali", headers=U, json={"oblast": "it", "naslov": "Šesti", "nivo": "pocetni"}), 429)
XF = {"X-Forwarded-For": "9.9.9.9"}   # isprobavanje mnogo naloga sa jedne adrese
for i in range(50):
    ok(c.post("/auth/prijava", headers=XF, json={"email": f"nepostoji{i}@x.rs", "password": "pogresna1"}), 401)
ok(c.post("/auth/prijava", headers=XF, json={"email": "novi@x.rs", "password": "pogresna1"}), 429)
ok(c.post("/auth/prijava", headers={"X-Forwarded-For": "8.8.8.8"}, json={"email": "nepostoji@x.rs", "password": "pogresna1"}), 401)   # druga adresa radi
assert ok(c.get("/obavestenja", headers=U))["stavke"] and ok(c.delete("/obavestenja", headers=U))["obrisano"] > 0
assert ok(c.get("/obavestenja", headers=U)) == {"neprocitano": 0, "stavke": []} and ok(c.get("/obavestenja", headers=M))["stavke"]   # tuđa ostaju
print("SVI API TESTOVI PROŠLI")
