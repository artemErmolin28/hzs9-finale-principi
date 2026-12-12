"""Test celog toka API-ja na privremenoj SQLite bazi.
Pokretanje (iz foldera back/): pip install httpx && python test_api.py"""
import os, sys, tempfile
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
main.posta.posalji_kod = lambda email, ime, kod: kodovi.__setitem__(email, kod)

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
U, uj = reg("ucenik@x.rs", "Uros")
A, aj = reg("admin@x.rs", "Admin")
assert aj["admin"] and not mj["admin"]
assert [o["slug"] for o in ok(c.get("/oblasti"))][:2] == ["it", "dizajn"]
# anketa sa više stilova
ok(c.put("/anketa", headers=U, json={"vestine": [{"oblast": "it", "uloga": "uci", "nivo": "pocetni"}], "profil": {"stilovi": ["prakticni", "korak"]}}))
ok(c.put("/anketa", headers=M, json={"vestine": [{"oblast": "it", "uloga": "uci", "nivo": "srednji"}], "profil": {"stilovi": ["korak"]}}))
# provera znanja: pitanja bez odgovora, pad pa pauza, pa prolaz
qs = ok(c.get("/provera/it", headers=M)); assert "correct" not in qs[0]
r = ok(c.post("/provera/it", headers=M, json={"odgovori": [2, 2, 2]})); assert not r["polozeno"]
ok(c.post("/provera/it", headers=M, json={"odgovori": [0, 1, 1]}), 429)
main.poslednji_pad.clear()
r = ok(c.post("/provera/it", headers=M, json={"odgovori": [0, 1, 1]})); assert r["polozeno"]
assert r["korisnik"]["statistika"]["poeni"] == 50, r["korisnik"]["statistika"]
# sertifikat → admin
ok(c.post("/anketa/verifikacija", headers=M, json={"oblast": "dizajn", "dokaz": "https://behance.net/mila"}))
ok(c.get("/admin/verifikacije", headers=M), 403)
pend = ok(c.get("/admin/verifikacije", headers=A)); assert len(pend) == 1
ok(c.post(f"/admin/verifikacije/{pend[0]['id']}", headers=A, json={"potvrdi": True}))
# mentori: učenik vidi mentora sa statistikom (bez proseka dok nema 3 ocene)
kart = ok(c.get("/mentori?oblast=it", headers=U)); assert len(kart) == 1 and kart[0]["statistika"]["poeni"] == 100 and kart[0]["statistika"]["prosek"] is None
code = kart[0]["anon_code"]
# signal → mentor prihvata (brz odgovor) → učenik prihvata → završeno → ocena
sig = ok(c.post("/signali", headers=U, json={"oblast": "it", "naslov": "C++ i algoritmi", "opis": "rekurzija", "nivo": "pocetni"}))
assert [s["id"] for s in ok(c.get("/signali/tabla", headers=M))] == [sig["id"]]
ms = ok(c.post(f"/signali/{sig['id']}/prihvati", headers=M))
ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=U, json={"zvezdice": 5}), 409)
r = ok(c.post(f"/mentorstva/{ms['id']}/prihvati", headers=U)); assert r["otkljucano"] and r["druga_strana"]["ime"] == "Mila" and r["druga_strana"]["godine"] == 17
ok(c.post(f"/mentorstva/{ms['id']}/zavrsi", headers=U))
ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=M, json={"zvezdice": 5}), 403)
r = ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=U, json={"zvezdice": 4, "pohvale": ["Jasno objašnjava"], "komentar": "super"})); assert r["ocenjeno"]
ok(c.post(f"/mentorstva/{ms['id']}/ocena", headers=U, json={"zvezdice": 5}), 409)
st = ok(c.get("/auth/ja", headers=M))["statistika"]
assert st["poeni"] == 50 + 50 + 20 + 5 and st["broj_ocena"] == 1 and st["prosek"] is None, st
# zahtev po šifri (drugi tok) → mentor prihvata
ms2 = ok(c.post("/mentorstva", headers=U, json={"mentor_code": code, "oblast": "it"}))
ok(c.post("/mentorstva", headers=U, json={"mentor_code": code, "oblast": "it"}), 409)
r = ok(c.post(f"/mentorstva/{ms2['id']}/prihvati", headers=M)); assert r["otkljucano"]
# radionica: mentor pravi, učenik se prijavljuje, ocena tek posle održane
rad = ok(c.post("/radionice", headers=M, json={"oblast": "it", "naslov": "Uvod u Python", "nivo": "pocetni", "vreme": "2026-12-20T18:00:00+01:00"}))
ok(c.post("/radionice", headers=U, json={"oblast": "it", "naslov": "Moja", "nivo": "pocetni", "vreme": "2026-12-20T18:00:00+01:00"}), 403)
r = ok(c.post(f"/radionice/{rad['id']}/prijava", headers=U)); assert r["prijavljen"]
ok(c.post(f"/radionice/{rad['id']}/ocena", headers=U, json={"zvezdice": 5}), 409)
ok(c.post(f"/radionice/{rad['id']}/odrzana", headers=U), 403)
r = ok(c.post(f"/radionice/{rad['id']}/odrzana", headers=M)); assert r["status"] == "odrzana" and r["moja"]
r = ok(c.post(f"/radionice/{rad['id']}/ocena", headers=U, json={"zvezdice": 5})); assert r["ocenjeno"]
st = ok(c.get("/auth/ja", headers=M))["statistika"]
assert st["poeni"] == 125 + 10 and st["broj_ocena"] == 2, st
print("istorija:", [(x["tekst"], x["poeni"]) for x in st["istorija"]])
print("pravila:", ok(c.get("/poeni")))
print("SVI API TESTOVI PROŠLI")
