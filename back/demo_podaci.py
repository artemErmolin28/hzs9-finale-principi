"""Demo sadržaj za prezentaciju: 2 kursa (pisani vodič + PDF + PPTX) i 2 radionice od 20 mesta.

Objavljuje sve kao TVOJ postojeći mentorski nalog (ne pravi lažne naloge), preko običnog API-ja:
    python demo_podaci.py --api http://localhost:8000 --email mentor@primer.rs
    python demo_podaci.py --api https://mentorhub-api-ymwb.onrender.com --email ...
Lozinka se kuca u terminalu. Nalog mora da ima bar jednu potvrđenu oblast.
"""
import argparse, getpass, json, os, sys, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

DEMO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "demo")

VODIC_IT = """# Pre nego što počneš
Instaliraj Python 3 sa python.org. Na Windowsu štikliraj „Add Python to PATH“.

# Prvi program
1. Napravi fajl zdravo.py
2. Upiši: print("Zdravo, svete")
3. U terminalu pokreni: python zdravo.py

# Igra „pogodi broj“
Računar zamisli broj od 1 do 100, a ti pogađaš. Posle svakog pokušaja kaže „veći“ ili „manji“. Ceo kod je u PDF-u ispod.

- Savet: grešku čitaj od poslednjeg reda — tu piše šta je pošlo naopako.
- Savet: posle svake promene pokreni program, ne čekaj da napišeš sve.

# Zadatak
Ograniči igru na 7 pokušaja i pitaj igrača da li želi novu partiju."""

VODIC_OPSTI = """# Pre časa
- Zapiši jedno konkretno pitanje ili zadatak koji ti nije jasan
- Napiši šta si već probao i gde si zapeo
- Pripremi materijal: zadatak, skicu, kod ili snimak

# Na času
1. Prvo ti objasni kako razumeš problem
2. Pitaj „zašto“, ne samo „kako“
3. Na kraju ponovi rešenje svojim rečima

# Posle časa
U roku od 24 sata uradi jedan sličan zadatak sam. Šta je bilo teško — to je tema sledećeg časa."""


def zahtev(api, put, token=None, body=None, fajl=None, method=None):
    headers = {}
    data = None
    if token:
        headers["Authorization"] = "Bearer " + token
    if fajl:
        data = open(fajl, "rb").read()
        headers["Content-Type"] = "application/octet-stream"
    elif body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(api + put, data=data, headers=headers, method=method or ("POST" if data else "GET"))
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.loads(r.read() or b"null")
    except urllib.error.HTTPError as e:
        sys.exit(f"{put}: {e.code} {e.read().decode(errors='replace')}")


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument("--api", default="http://localhost:8000")
    a.add_argument("--email", required=True)
    args = a.parse_args()
    api = args.api.rstrip("/")

    prijava = zahtev(api, "/auth/prijava", body={"email": args.email, "password": getpass.getpass("Lozinka: ")})
    token = prijava.get("token") or sys.exit("Nalog nije potvrđen — prvo se prijavi na sajtu i unesi kod iz mejla.")
    ja = zahtev(api, "/auth/ja", token)
    oblasti = [v["oblast"]["slug"] for v in ja["vestine"] if v["uloga"] == "predaje" and v["verifikacija"] == "potvrdjena"]
    if not oblasti:
        sys.exit("Nalog nema potvrđenu oblast. Na sajtu: Mentor → Dodaj dokaz znanja, pa ga odobri u admin panelu.")
    glavna = "it" if "it" in oblasti else oblasti[0]
    naziv = next(v["oblast"]["naziv"] for v in ja["vestine"] if v["oblast"]["slug"] == glavna)

    kursevi = [
        ({"oblast": glavna, "nivo": "pocetni", "trajanje": "4 lekcije · 2 nedelje",
          "naslov": "Python od nule kroz male igre" if glavna == "it" else f"{naziv}: prvi koraci",
          "opis": "Od instalacije do prve igre. Svaka lekcija je jedan mali program koji radi.",
          "teme": ["Python"] if glavna == "it" else [], "stilovi": ["prakticni", "korak"],
          "vodic": VODIC_IT if glavna == "it" else VODIC_OPSTI},
         ["python-od-nule.pdf", "python-igre-slajdovi.pptx"] if glavna == "it" else ["kako-uciti-uz-mentora.pdf", "kako-uciti-uz-mentora.pptx"]),
        ({"oblast": glavna, "nivo": "pocetni", "trajanje": "1 čitanje · 10 min", "naslov": "Kako da učiš uz mentora",
          "opis": "Šta da pripremiš pre časa, kako da pitaš i šta da radiš posle — za bilo koju oblast.",
          "teme": [], "stilovi": ["korak"], "vodic": VODIC_OPSTI},
         ["kako-uciti-uz-mentora.pdf", "kako-uciti-uz-mentora.pptx"]),
    ]
    for body, fajlovi in kursevi:
        k = zahtev(api, "/kursevi", token, body)
        for f in fajlovi:
            zahtev(api, f"/kursevi/{k['id']}/fajlovi?naziv={urllib.parse.quote(f)}", token, fajl=os.path.join(DEMO, f))
        print(f"kurs: {k['naslov']} (+{len(fajlovi)} priloga)")

    subota = datetime.now(timezone.utc) + timedelta(days=(5 - datetime.now().weekday()) % 7 or 7)
    radionice = [
        {"naslov": "Python kroz male igre — uživo" if glavna == "it" else f"{naziv}: radionica za početnike",
         "opis": "Zajedno pravimo igru pogađanja brojeva od nule. Bez prethodnog znanja.",
         "vreme": subota.replace(hour=17, minute=0, second=0, microsecond=0).isoformat(), "trajanje_min": 90,
         "link": "https://meet.google.com/", "uputstvo": "Instaliraj Python 3 pre radionice. Uđi 5 minuta ranije, kamera nije obavezna."},
        {"naslov": "Kako da postaviš dobro pitanje mentoru", "opis": "Kratka radionica: od „ništa mi nije jasno“ do pitanja na koje se brzo odgovara.",
         "vreme": (subota + timedelta(days=3)).replace(hour=18, minute=0, second=0, microsecond=0).isoformat(), "trajanje_min": 60,
         "link": "https://discord.com/", "uputstvo": "Ponesi jedan zadatak ili problem na kom si zapeo."},
    ]
    for r in radionice:
        w = zahtev(api, "/radionice", token, {**r, "oblast": glavna, "nivo": "pocetni", "min_ucesnika": 1, "max_ucesnika": 20})
        print(f"radionica: {w['naslov']} (20 mesta)")
    print("Gotovo. Linkovi za poziv u radionicama su primer (meet.google.com / discord.com).")


if __name__ == "__main__":
    main()
