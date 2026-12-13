"""Test opterećenja: N korisnika istovremeno prolazi ceo tok (pregled → signal → prihvatanje → poruke).
Samo za LOKALNI server (produkciju ne dira). Server i skripta moraju koristiti istu bazu, npr.:
  DATABASE_URL=postgresql+psycopg://... uvicorn main:app --port 8000          # jedan proces, kao na Render-u
  DATABASE_URL=postgresql+psycopg://... python test_opterecenja.py --korisnici 50,100,150
Korisnici i sesije se upisuju direktno u bazu, jer registracija ima ograničenje mejlova."""
import argparse, collections, asyncio, hashlib, secrets, statistics, time
from urllib.parse import urlparse
import httpx
from database import SessionLocal
import models

def napravi_korisnike(n: int, oznaka: str):
    """Pola učenika, pola mentora; vraća listu (token, mod)."""
    out = []
    with SessionLocal() as db:
        for i in range(n):
            mod = "mentor" if i % 2 else "ucenik"
            u = models.User(email=f"opt-{oznaka}-{i}@test.rs", password_hash="x", ime=f"Test{i}",
                            anon_code="T-" + secrets.token_hex(4).upper(), mod=mod, verifikovan=True)
            db.add(u); db.flush()
            token = secrets.token_urlsafe(32)
            db.add(models.Sesija(token_hash=hashlib.sha256(token.encode()).hexdigest(), user_id=u.id))
            out.append((token, mod))
        db.commit()
    return out

class Merac:
    def __init__(self, c: httpx.AsyncClient):
        self.c, self.rez = c, []   # (faza, ms, status)
    async def __call__(self, faza, metod, put, token, json=None):
        t = time.perf_counter()
        try:
            r = await self.c.request(metod, put, json=json, headers={"Authorization": "Bearer " + token})
            status = r.status_code
        except httpx.HTTPError as e:
            r, status = None, type(e).__name__   # npr. ReadTimeout
        self.rez.append((faza, (time.perf_counter() - t) * 1000, status))
        return r.json() if r is not None and status < 400 else None

async def krug(url: str, n: int):
    korisnici = napravi_korisnike(n, str(int(time.time() * 1000)))
    ucenici = [t for t, m in korisnici if m == "ucenik"]
    mentori = [t for t, m in korisnici if m == "mentor"]
    async with httpx.AsyncClient(base_url=url, timeout=60, limits=httpx.Limits(max_connections=n, keepalive_expiry=3)) as c:   # kraće od 5 s posle kojih uvicorn zatvara konekciju
        req = Merac(c)
        sve = lambda coros: asyncio.gather(*coros)
        start = time.perf_counter()
        # 1. anketa (učenik uči IT, mentor predaje IT)
        await sve(req("anketa", "PUT", "/anketa", t, {"vestine": [{"oblast": "it", "uloga": "uci", "nivo": "pocetni"}], "profil": {"stilovi": ["korak"]}}) for t in ucenici)
        await sve(req("anketa", "PUT", "/anketa", t, {"vestine": [{"oblast": "it", "uloga": "predaje", "nivo": "napredni"}], "profil": {"stilovi": ["korak"]}}) for t in mentori)
        # 2. pregled: svaki korisnik otvara strane (6 zahteva istovremeno po korisniku)
        async def pregled(t, mod):
            await sve(req("pregled", "GET", p, t) for p in ["/auth/ja", "/mentori" if mod == "ucenik" else "/signali/tabla",
                                                             "/obavestenja", "/razgovori", "/kursevi", "/radionice"])
        await sve(pregled(t, m) for t, m in korisnici)
        # 3. učenici traže slične rešene signale i šalju signal
        tekst = "Ne razumem rekurziju u C++, kako da napišem faktorijel"
        await sve(req("signali", "POST", "/arhiva/slicni", t, {"oblast": "it", "tekst": tekst}) for t in ucenici)
        signali = await sve(req("signali", "POST", "/signali", t, {"oblast": "it", "naslov": "Rekurzija u C++", "opis": tekst, "nivo": "pocetni"}) for t in ucenici)
        # 4. mentor i prihvata signal učenika i (tabla, prihvati), pa učenik potvrđuje
        async def prihvati(t, s):
            await req("prihvatanje", "GET", "/signali/tabla", t)
            return await req("prihvatanje", "POST", f"/signali/{s['id']}/prihvati", t) if s else None
        ms = await sve(prihvati(t, s) for t, s in zip(mentori, signali))
        await sve(req("prihvatanje", "POST", f"/mentorstva/{m['id']}/prihvati", t) for t, m in zip(ucenici, ms) if m)
        # 5. poruke: obe strane šalju po 3 poruke i čitaju razgovor (kao osvežavanje na 5 s)
        async def razgovor(t, mid):
            for i in range(3):
                await req("poruke", "POST", f"/mentorstva/{mid}/poruke", t, {"tekst": f"Poruka {i}"})
                await req("poruke", "GET", f"/mentorstva/{mid}/poruke", t)
            await req("poruke", "GET", "/obavestenja", t)
        await sve(razgovor(t, m["id"]) for par in zip(ucenici, mentori, ms) if par[2] for t, m in [(par[0], par[2]), (par[1], par[2])])
        trajanje = time.perf_counter() - start
    return req.rez, trajanje

def p95(v):
    v = sorted(v)
    return v[min(len(v) - 1, int(len(v) * 0.95))]

def izvestaj(n, rez, trajanje):
    redovi = []
    for faza in dict.fromkeys(f for f, _, _ in rez):
        ms = [m for f, m, _ in rez if f == faza]
        gr = sum(1 for f, _, s in rez if f == faza and s != 200)
        redovi.append((faza, len(ms), statistics.mean(ms), p95(ms), max(ms), gr))
    ms = [m for _, m, _ in rez]
    gr = sum(1 for _, _, s in rez if s != 200)
    if gr:
        print("statusi grešaka:", collections.Counter(s for _, _, s in rez if s != 200))
    print(f"\n## {n} korisnika istovremeno: {len(rez)} zahteva za {trajanje:.1f} s ({len(rez) / trajanje:.0f} zahteva/s)")
    print("| Faza | Zahteva | Prosek (ms) | p95 (ms) | Najduže (ms) | Greške |\n|---|---|---|---|---|---|")
    for f, k, a, p, mx, g in redovi + [("**ukupno**", len(ms), statistics.mean(ms), p95(ms), max(ms), gr)]:
        print(f"| {f} | {k} | {a:.0f} | {p:.0f} | {mx:.0f} | {g} |")
    return gr

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="http://localhost:8000")
    ap.add_argument("--korisnici", default="50,100,150")
    a = ap.parse_args()
    assert urlparse(a.url).hostname in ("localhost", "127.0.0.1"), "Test opterećenja se pokreće samo na lokalnom serveru"
    httpx.get(a.url + "/oblasti", timeout=10).raise_for_status()   # server mora da radi
    greske = 0
    for n in map(int, a.korisnici.split(",")):
        rez, trajanje = asyncio.run(krug(a.url, n))
        greske += izvestaj(n, rez, trajanje)
    print("\nTEST OPTEREĆENJA PROŠAO" if greske == 0 else f"\nGREŠAKA: {greske}")
