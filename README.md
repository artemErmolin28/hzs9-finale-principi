<div align="center">

# 🎓 MentorHub: Mentorstvo 2.0

**Uči i predaj bez predrasuda.** Platforma na kojoj srednjoškolci i studenti nalaze mentora po znanju i stilu učenja, a ne po imenu. Svi se vide samo pod anonimnom šifrom (npr. `M-845P`), a ime, škola i kontakt se otkrivaju tek kad obe strane prihvate mentorstvo.

[![Sajt](https://img.shields.io/badge/sajt-www.mentorhub.website-0f766e?style=for-the-badge)](https://www.mentorhub.website)
[![API](https://img.shields.io/badge/API-mentorhub--api.onrender.com-1d3557?style=for-the-badge)](https://mentorhub-api-ymwb.onrender.com/oblasti)

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy_2-D71F00?logo=sqlalchemy&logoColor=white)
![JavaScript](https://img.shields.io/badge/Vanilla_JS-F7DF1E?logo=javascript&logoColor=black)
![Render](https://img.shields.io/badge/Render-46E3B7?logo=render&logoColor=black)

</div>

---

## Sadržaj

- [O projektu](#o-projektu)
- [Funkcionalnosti](#funkcionalnosti)
- [Arhitektura](#arhitektura)
- [Tehnologije](#tehnologije)
- [Struktura projekta](#struktura-projekta)
- [Pokretanje lokalno](#pokretanje-lokalno)
- [Promenljive okruženja](#promenljive-okruženja)
- [Poeni, ocene i dokaz znanja](#poeni-ocene-i-dokaz-znanja)
- [API](#api)
- [Model podataka](#model-podataka)
- [Bezbednost](#bezbednost)
- [Testovi](#testovi)
- [Objava i automatsko ažuriranje](#objava-i-automatsko-ažuriranje)

---

## O projektu

Učenik koji ne razume gradivo retko traži pomoć: stidi se, ne zna koga da pita, a kad i nađe nekoga, bira po imenu, školi ili godinama, ne po tome da li ta osoba ume da objasni baš ono što mu treba. Zato je pitanje: **kako spojiti učenika sa mentorom koji zna tačno to, na njegovom nivou i na način koji mu odgovara, bez predrasuda?**

MentorHub rešava baš to:

1. Učenik popuni **anketu** (oblasti, uže teme, nivo i stil učenja). Traje nekoliko sekundi.
2. Pošalje **signal**: šta mu treba, sa oznakama tema. Signal stiže samo mentorima koji to predaju.
3. Mentor prihvati signal (ili učenik sam zatraži mentorstvo od mentora sa liste), i **oboje vide samo šifre**.
4. Kad obe strane prihvate, **otključava se kontakt**: dogovaraju termine, dopisuju se, posle časa učenik ocenjuje mentora.

Uz to postoje **grupne radionice**, **kursevi i vodiči** sa PDF/PPTX prilozima, **arhiva rešenih signala** (pre slanja server traži sličan već rešen problem), **prijatelji** i **poruke**.

Jedan nalog ima dve uloge, **Učenik** i **Mentor**, a menja ih prekidač u vrhu strane.

---

## Funkcionalnosti

| | Funkcionalnost | Opis |
|---|---|---|
| 🔐 | **Registracija sa kodom na email** | Ime, prezime, godine, kontakt i 6-cifreni kod koji server šalje na email. Zaboravljena lozinka preko koda. Sesija traje 30 dana. |
| 🎭 | **Anonimne šifre** | Svako se vidi kao `M-XXXX` sa apstraktnim avatarom. Ime, škola i kontakt tek u otključanom mentorstvu (ime i prijatelju). |
| 📋 | **Anketa** | 9 oblasti (IT, dizajn, umetnost, nauka, biznis, jezici, sport, zanati, društvene nauke) i 134 uže teme, nivo i stil učenja. |
| 🧭 | **Lista mentora po poklapanju** | Mentori sortirani po skoru (oblast, nivo, stil, iste teme, dokaz znanja), uz razloge poklapanja. |
| 📡 | **Signali** | Učenik šalje signal, mentor iz te oblasti ga vidi na tabli i prihvata. Slični signali se grupišu, pa mentor jednim klikom pravi radionicu za sve. |
| 🗂️ | **Arhiva signala** | Mentor pri završetku upiše problem i rešenje. Dok učenik piše signal, server traži sličan rešen (koreni reči, srodni pojmovi, greške u kucanju) i nudi „Pogledaj rešenje“. |
| 🤝 | **Mentorstvo** | Zahtev → obostrano prihvatanje → otključan kontakt. Mentor predlaže 1–3 termina (online ili uživo), učenik bira, dugme „Dodaj u kalendar“. |
| 💬 | **Poruke** | Razgovori sa mentorima, prijateljima i grupama. Brisanje za sebe ili za sve, prijava poruke moderatorima. Na telefonu kao aplikacija za poruke. |
| 👥 | **Prijatelji** | Dodavanje po šifri ili sa profila. Prihvaćeni prijatelji vide pravo ime, mejl nikad. |
| 🧑‍🏫 | **Grupne radionice** | Do 50 mesta, brojač „14 / 20“, tačno vreme i link tek posle prijave, spisak članova, ocena posle održane. |
| 📚 | **Kursevi i vodiči** | Pisani vodič i do 5 PDF/PPTX priloga (do 10 MB, server proverava sadržaj fajla). Učenici čija se anketa poklapa dobiju obaveštenje. |
| 🏅 | **Dokaz znanja, poeni i ocene** | Opcionalan GitHub, portfolio ili sertifikat koji odobrava moderator. Poeni od ocena i rada, nivoi mentora, nov mentor ima ograničenje. |
| 🔔 | **Obaveštenja** | Zvonce za mentorstva, termine, poruke (sa imenom ako je prijatelj), kurseve i signale. Otvoren razgovor briše svoja obaveštenja. |
| 🛡️ | **Moderacija** | Uloge korisnik / moderator / admin, prijave, ban na N dana ili trajno, uklanjanje sadržaja, dokazi znanja i dnevnik moderacije. |
| 🌗 | **Izgled** | Svetla i tamna tema, prilagođeno telefonu (donja traka), adrese bez `.html`, obaveštenje o kolačićima. |

---

## Arhitektura

```mermaid
flowchart LR
    U([👤 Korisnik]) -->|HTTPS| F

    subgraph Loopia
        F["<b>Frontend</b><br/>www.mentorhub.website<br/>HTML · CSS · JS"]
    end

    subgraph Render
        B["<b>Backend</b><br/>mentorhub-api<br/>FastAPI + Uvicorn"]
        D[("<b>PostgreSQL</b><br/>mentorhub-db")]
    end

    E["<b>EmailJS</b><br/>slanje koda"]

    F -->|fetch + Bearer token| B
    B -->|SQLAlchemy| D
    B -->|REST API| E
    E -->|email sa kodom| U
```

- **Frontend** je statički sajt bez build koraka i bez frameworka. Na Loopii ga služi Apache, a `.htaccess` daje adrese bez `.html`.
- **Backend** je FastAPI aplikacija koja pri pokretanju **sama pravi tabele** i ubacuje 9 oblasti. Nove kolone u postojećim tabelama dodaje sama (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`).
- **Prilozi kurseva** (PDF, PPTX) čuvaju se u bazi, jer se disk na Renderu briše pri svakoj objavi.
- **Kod za potvrdu** pravi i šalje **server** preko EmailJS REST API-ja. Ključevi nikad ne stižu do browsera.
- `front/js/app.js` sam bira backend: na `localhost`-u `http://localhost:8000`, inače Render.

---

## Tehnologije

| Sloj | Tehnologija |
|---|---|
| Frontend | HTML5, CSS3, čist JavaScript (bez frameworka), ikonice Lucide, fontovi DM Sans i Bricolage Grotesque |
| Backend | Python 3.13, FastAPI, Uvicorn, Pydantic 2 |
| Baza | PostgreSQL (lokalno može i SQLite), SQLAlchemy 2 (ORM), psycopg 3 |
| Email | EmailJS (REST API sa servera) |
| Hosting | Loopia (frontend), Render (backend i baza) |
| CI/CD | GitHub Actions (FTP objava frontenda, buđenje servera), Render Blueprint (backend) |

---

## Struktura projekta

```
hzs9-finale-principi/
├── front/                      # statički sajt
│   ├── index.html              # početna: hero, brojke uživo, 9 oblasti
│   ├── signali.html            # učenik: mentori, signali, mentorstva; mentor: tabla signala i učenici
│   ├── grupe.html              # grupne radionice
│   ├── kursevi.html            # kursevi i vodiči
│   ├── poruke.html             # razgovori, prijatelji, grupe
│   ├── mentor.html             # javni anonimni profil: /mentor?code=M-XXXX
│   ├── anketa.html             # anketa u 3 koraka
│   ├── nalog.html              # prijava, registracija, moj nalog, poeni
│   ├── admin.html              # administracija (moderatori i admini)
│   ├── .htaccess               # adrese bez .html, keš
│   ├── css/style.css           # jedan fajl, tamna tema pod [data-theme="dark"]
│   └── js/
│       ├── app.js              # zajedničko: api(), prijava, meni, zvonce, prozori, dokaz znanja
│       ├── data.js             # oblasti, teme, nivoi, stilovi
│       └── signali.js, grupe.js, kursevi.js, poruke.js, mentor.js, anketa.js, nalog.js, admin.js
│
├── back/                       # FastAPI backend
│   ├── main.py                 # aplikacija, sve rute, poeni, skor poklapanja
│   ├── models.py               # SQLAlchemy modeli (tabele)
│   ├── schemas.py              # Pydantic šeme (ulaz i izlaz API-ja)
│   ├── database.py             # veza sa bazom
│   ├── posta.py                # slanje koda preko EmailJS-a
│   ├── slicnost.py             # prepoznavanje sličnog pitanja u arhivi (bez AI-ja)
│   ├── demo_podaci.py          # demo kursevi i radionice za prezentaciju
│   ├── test_api.py             # test celog toka
│   ├── test_ogranicenja.py     # baza sama odbija besmislene redove
│   ├── test_slicnost.py        # 36 parova pitanja za arhivu
│   ├── test_opterecenja.py     # 50/100/150 korisnika istovremeno
│   ├── requirements.txt
│   └── .env.example            # primer podešavanja
│
├── .github/workflows/
│   ├── deploy-front.yml        # automatska objava frontenda na Loopiu
│   └── budi-server.yml         # ping backenda na 5 min da Render ne zaspi
└── render.yaml                 # Render Blueprint: baza + backend
```

---

## Pokretanje lokalno

### Šta ti treba

- Python 3.12 ili noviji
- Git
- PostgreSQL **nije obavezan**: za probanje je dovoljan SQLite

### 1. Kloniraj repozitorijum

```bash
git clone https://github.com/artemErmolin28/hzs9-finale-principi.git
cd hzs9-finale-principi
```

### 2. Pokreni backend

```bash
cd back
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

Najbrže je bez PostgreSQL-a. U `.env` upiši:

```env
DATABASE_URL=sqlite:///lokalno.db
DEV=1
ADMIN_EMAILS=tvoj@mejl.rs
```

Uz `DEV=1` kod za registraciju se **ispiše u konzolu** umesto da se pošalje mejlom. Sa PostgreSQL-om: `createdb mentorstvo` i `DATABASE_URL=postgresql://korisnik:lozinka@localhost:5432/mentorstvo`.

```bash
uvicorn main:app --reload
```

Backend radi na **http://localhost:8000**, a uz `DEV=1` interaktivna dokumentacija API-ja je na **http://localhost:8000/docs**. Tabele i oblasti se prave same.

### 3. Pokreni frontend

U drugom terminalu, iz korena repozitorijuma:

```bash
npx serve front -l 3000
```

Otvori **http://localhost:3000**. `serve` zna adrese bez `.html` (`/nalog`, `/signali`). Ako nemaš Node, može i `python3 -m http.server 3000 -d front`, ali tada otvaraj `/nalog.html`, `/signali.html` itd. Uz `DEV=1` backend prihvata zahteve sa `localhost`-a na bilo kom portu.

### 4. Probaj tok

1. Registruj se na `/nalog`, kod prepiši iz konzole backenda.
2. Popuni anketu kao **Mentor** (šta predaješ) i, po želji, dodaj dokaz znanja. Kao admin ga sam odobriš u **Admin panel → Dokazi znanja**.
3. U drugom browseru (ili privatnom prozoru) napravi drugi nalog kao **Učenik** i pošalji signal.
4. Prihvati signal kao mentor, pa kao učenik prihvati mentorstvo: kontakt se otključava.

---

## Promenljive okruženja

Sve se podešavaju u `back/.env` lokalno, odnosno u **Environment** na Renderu.

| Promenljiva | Obavezna | Opis |
|---|:---:|---|
| `DATABASE_URL` | ✅ | Adresa baze: `postgresql://korisnik:lozinka@host:port/baza`, ili lokalno `sqlite:///lokalno.db` |
| `CORS_ORIGINS` | | Sajtovi koji smeju da zovu API, odvojeni zarezom. `localhost` je dozvoljen samo uz `DEV=1` |
| `EMAILJS_SERVICE_ID` | ✅* | ID EmailJS servisa |
| `EMAILJS_TEMPLATE_ID` | ✅* | ID šablona za mejl sa kodom |
| `EMAILJS_PUBLIC_KEY` | ✅* | Javni ključ EmailJS naloga |
| `EMAILJS_PRIVATE_KEY` | ✅* | Privatni ključ, **tajna**, nikad u kodu ni na GitHubu |
| `ADMIN_EMAILS` | | Emailovi naloga koji su **admini**, odvojeni zarezom. Admin se postavlja samo ovde, nikad sa sajta |
| `MAX_MEJLOVA_DNEVNO` | | Najviše mejlova sa kodom dnevno za ceo sajt (čuva EmailJS kvotu). Podrazumevano `150` |
| `DEV` | | `1` = kod se ispisuje u konzolu, radi `/docs` i API prima zahteve sa `localhost`-a. **Samo lokalno.** |

\* Obavezno na produkciji. Lokalno može da se zameni sa `DEV=1`.

---

## Poeni, ocene i dokaz znanja

**Dokaz znanja je opcionalan.** Mentor može da pošalje GitHub, portfolio, sertifikat ili drugi link. Moderator ili admin ga pregleda u admin panelu, bira koliko poena donosi (obično 50) i odobrava ili odbija. Link vidi samo moderacija, jer bi otkrio identitet; učenici vide samo bedž, npr. „Proveren GitHub“. Mini-testa nema: AI bi ga rešio za par sekundi i ništa ne bi dokazao.

**Nov mentor** (bez odobrenog dokaza i bez dobrih ocena) odmah vidi signale i prima učenike, ali najviše **2 istovremeno**. Ograničenje nestaje uz odobren dokaz ili 3 ocene sa prosekom 4+ (bedž „Potvrđen od učenika“). Tek tada može da objavi kurs i vodi radionicu.

| Za šta | Poeni |
|---|---|
| Ocena 5 ★ / 4 ★ / 3 ★ (svaki učenik se broji jednom, poslednjom ocenom) | +20 / +10 / +5 |
| Održan čas 1 na 1 (potvrđuje ga **učenik**) | +20 |
| Svaki učenik koji oceni održanu radionicu | +10 |
| Odobren dokaz znanja (bira moderator) | obično +50 |
| Signal prihvaćen za manje od 24 h | +5 |

Nivoi: **Novi mentor** (0), **Iskusni** (200), **Pro** (600), **Elitni** (1500). Prosek ocena se prikazuje tek od 3 ocene, da se ne bi pogodilo ko je šta dao.

Primer: Mila doda GitHub i moderator ga odobri (+50), održi 6 časova sa 4 učenika (+120), a ti učenici joj daju 5, 5, 4 i 5 (+70). Ima 240 poena, pa je **Iskusni mentor**, a na kartici joj stoji ★ 4.75 (4).

---

## API

Kompletna interaktivna dokumentacija (Swagger) je lokalno na **http://localhost:8000/docs** (uz `DEV=1`). Na produkciji je isključena.

🔒 = prijavljen korisnik • 🛡️ = moderator ili admin • 👑 = samo admin

<details>
<summary><b>Prijava i nalog</b></summary>

| Metoda | Ruta | Opis |
|---|---|---|
| `POST` | `/auth/registracija` | Pravi nepotvrđen nalog i šalje kod na email |
| `POST` | `/auth/potvrdi` | Proverava kod i vraća token sesije |
| `POST` | `/auth/kod-ponovo` | Novi kod, najranije posle 60 s |
| `POST` | `/auth/prijava` | Email i lozinka → token |
| `POST` | `/auth/zaboravljena-lozinka`, `/auth/nova-lozinka` | Nova lozinka preko koda na email |
| `POST` | `/auth/odjava` 🔒 | Poništava trenutnu sesiju |
| `GET` / `PATCH` / `DELETE` | `/auth/ja` 🔒 | Moj nalog (sa poenima i istorijom), izmena, brisanje sa svim podacima |
| `PUT` | `/auth/ja/mod` 🔒 | Prekidač Učenik / Mentor |
| `PUT` | `/anketa` 🔒 | Oblasti, teme, nivo, stil |
| `POST` | `/anketa/verifikacija` 🔒 | Slanje dokaza znanja (GitHub, portfolio, sertifikat, link) |

</details>

<details>
<summary><b>Mentori, signali i arhiva</b></summary>

| Metoda | Ruta | Opis |
|---|---|---|
| `GET` | `/oblasti` | 9 oblasti |
| `GET` | `/mentori` | Anonimni mentori sortirani po poklapanju (`?oblast=`, `?nivo=`, `?stil=`) |
| `GET` | `/mentori/{code}` | Javni profil mentora: oblasti, stil, poeni, utisci, kursevi, radionice |
| `GET` | `/korisnici/{code}` | Mali javni profil učenika |
| `GET` | `/javno/statistika`, `/poeni` | Brojke za početnu, pravila poena |
| `POST` | `/signali` 🔒 | Nov signal (oblast, oznake, opis, nivo) |
| `GET` | `/signali/moji`, `/signali/tabla` 🔒 | Moji signali / tabla mentora |
| `POST` | `/signali/{id}/prihvati`, `/signali/{id}/otkazi` 🔒 | Mentor prihvata / učenik otkazuje |
| `GET` | `/arhiva` 🔒 | Rešeni signali, pretraga i filter po oblasti |
| `POST` | `/arhiva/slicni` 🔒 | Sličan rešen problem dok učenik piše signal |

</details>

<details>
<summary><b>Mentorstvo, termini i ocene</b></summary>

| Metoda | Ruta | Opis |
|---|---|---|
| `GET` / `POST` | `/mentorstva` 🔒 | Moja mentorstva / zahtev mentoru po šifri |
| `POST` | `/mentorstva/{id}/prihvati`, `/odbij`, `/zavrsi` 🔒 | Prihvatanje (oboje → otključan kontakt), odbijanje, završetak sa upisom u arhivu |
| `POST` | `/mentorstva/{id}/termini` 🔒 | Mentor predlaže 1–3 termina |
| `POST` | `/mentorstva/{id}/termini/{tid}/potvrdi`, `/otkazi` 🔒 | Učenik bira termin / otkazivanje |
| `POST` | `/mentorstva/{id}/termini/odbij` 🔒 | Učenik odbija sve uz poruku |
| `POST` | `/mentorstva/{id}/termini/{tid}/odrzan` 🔒 | Učenik potvrđuje održan čas (+20 mentoru) |
| `POST` | `/mentorstva/{id}/ocena` 🔒 | Ocena 1–5, pohvale, komentar |

</details>

<details>
<summary><b>Radionice i kursevi</b></summary>

| Metoda | Ruta | Opis |
|---|---|---|
| `GET` / `POST` | `/radionice` | Radionice / nova radionica 🔒 |
| `PATCH` | `/radionice/{id}` 🔒 | Izmena svoje radionice |
| `POST` / `DELETE` | `/radionice/{id}/prijava` 🔒 | Prijava i odjava |
| `POST` | `/radionice/{id}/odrzana`, `/radionice/{id}/ocena` 🔒 | Označi održanu / oceni |
| `GET` / `POST` | `/kursevi` | Kursevi / nov kurs 🔒 |
| `PATCH` / `DELETE` | `/kursevi/{id}` 🔒 | Izmena / uklanjanje svog kursa |
| `POST` / `DELETE` | `/kursevi/{id}/upis` 🔒 | Upis i ispis |
| `POST` | `/kursevi/{id}/fajlovi` 🔒 | Prilog PDF ili PPTX (sirovi bajtovi, do 10 MB) |
| `GET` / `DELETE` | `/kursevi/fajlovi/{fid}` | Pregled ili preuzimanje / brisanje 🔒 |

</details>

<details>
<summary><b>Poruke, prijatelji i obaveštenja</b></summary>

| Metoda | Ruta | Opis |
|---|---|---|
| `GET` | `/razgovori` 🔒 | Svi razgovori sa poslednjom porukom i brojem nepročitanih |
| `GET` / `POST` | `/mentorstva/{id}/poruke`, `/prijatelji/{id}/poruke`, `/grupe/{id}/poruke` 🔒 | Čitanje i slanje poruka |
| `POST` | `.../poruke/obrisi` 🔒 | Brisanje za sebe ili za sve (samo svoje) |
| `POST` | `.../poruke/{pid}/prijavi` 🔒 | Prijava poruke moderatorima (tekst ostaje kao dokaz) |
| `GET` / `POST` | `/prijatelji` 🔒 | Prijatelji i zahtevi / zahtev po šifri |
| `POST` / `DELETE` | `/prijatelji/{id}/prihvati`, `/prijatelji/{id}` 🔒 | Prihvatanje / odbijanje ili prekid |
| `GET` | `/grupe/moje`, `/grupe/{id}/clanovi` 🔒 | Moje grupe / članovi (ime samo prijateljima) |
| `GET` | `/obavestenja` 🔒 | Zvonce |
| `POST` | `/obavestenja/procitana` 🔒 | Sve pročitano |

</details>

<details>
<summary><b>Moderacija</b></summary>

| Metoda | Ruta | Opis |
|---|---|---|
| `POST` | `/prijave` 🔒 | Prijava korisnika moderatorima |
| `GET` | `/admin/statistika` 🛡️ | Brojke i šta čeka |
| `GET` | `/admin/verifikacije` 🛡️ | Dokazi znanja na proveri, sa linkom |
| `POST` | `/admin/verifikacije/{id}` 🛡️ | Odobri (uz poene 0–500) ili odbij |
| `GET` | `/admin/korisnici` 🛡️ | Pretraga korisnika |
| `POST` / `DELETE` | `/admin/korisnici/{id}/ban` 🛡️ | Ban na N dana ili trajno / skidanje bana |
| `PUT` | `/admin/korisnici/{id}/uloga` 👑 | Postavljanje ili uklanjanje moderatora |
| `DELETE` | `/admin/korisnici/{id}` 👑 | Brisanje naloga |
| `GET` | `/admin/prijave` 🛡️, `POST /admin/prijave/{id}/odbaci` 🛡️ | Prijave i odbacivanje |
| `DELETE` | `/admin/signali/{id}`, `/admin/radionice/{id}` 🛡️ | Uklanjanje sadržaja |
| `GET` | `/admin/dnevnik` 🛡️ | Dnevnik moderacije |

</details>

### Tok mentorstva

```mermaid
sequenceDiagram
    actor U as Učenik (M-SQCN)
    participant B as Backend
    actor M as Mentor (M-DN5Y)

    U->>B: POST /signali (IT, #Python)
    B-->>M: obaveštenje: nov signal u tvojoj oblasti
    M->>B: POST /signali/{id}/prihvati
    B-->>U: mentor M-DN5Y je prihvatio
    U->>B: POST /mentorstva/{id}/prihvati
    B-->>U: kontakt otključan (ime, škola, kontakt)
    B-->>M: kontakt otključan
    M->>B: predlaže termine
    U->>B: bira termin, posle časa „Čas je održan“
    U->>B: POST /mentorstva/{id}/ocena
    B->>B: poeni mentoru (+20 čas, +20 za 5 ★)
```

---

## Model podataka

```mermaid
erDiagram
    USERS ||--o{ SESIJE : ima
    USERS ||--o| KODOVI : "čeka potvrdu"
    USERS ||--o{ VESTINE : "uči / predaje"
    USERS ||--o| VIBE_PROFILI : "stil učenja"
    USERS ||--o{ SIGNALI : šalje
    OBLASTI ||--o{ VESTINE : ""
    OBLASTI ||--o{ SIGNALI : ""
    GRUPE ||--o| MENTORSTVA : "1 na 1"
    GRUPE ||--o| RADIONICE : grupna
    GRUPE ||--o| KURSEVI : kurs
    GRUPE ||--o{ CLANSTVA : članovi
    GRUPE ||--o{ PORUKE : razgovor
    GRUPE ||--o{ TERMINI : termini
    GRUPE ||--o{ OCENE : ocene
    KURSEVI ||--o{ KURS_FAJLOVI : prilozi
    USERS ||--o{ PRIJATELJSTVA : "šalje / prima"
    PRIJATELJSTVA ||--o{ PORUKE_PRIJATELJU : razgovor
    USERS ||--o{ OBAVESTENJA : zvonce
    USERS ||--o{ PRIJAVE : "prijavljuje / prijavljen"
```

| Tabela | Šta čuva |
|---|---|
| `users` | Nalozi: ime, email, heš lozinke, anonimna šifra, uloga, mod (učenik/mentor), ban |
| `sesije`, `kodovi` | Heševi tokena i kodova za potvrdu, rok važenja, broj pokušaja |
| `oblasti` | 9 oblasti |
| `vestine` | Šta korisnik uči ili predaje, nivo, teme, dokaz znanja (vrsta, status, poeni) |
| `vibe_profili` | Stil učenja ili predavanja i opis |
| `signali` | Šta učeniku treba: oblast, oznake, nivo, status |
| `arhiva_signala` | Rešeni problemi: pitanje i rešenje, samo šifre |
| `grupe`, `clanstva` | Zajednička osnova mentorstva, radionice i kursa (isti `id`) i članovi |
| `mentorstva`, `termini` | Mentorstvo 1 na 1, ko je prihvatio, otključan kontakt, termini |
| `radionice`, `kursevi`, `kurs_fajlovi` | Grupne radionice, kursevi i prilozi (bajtovi u bazi) |
| `poruke`, `poruke_prijatelju`, `skrivene_poruke` | Poruke u grupama i sa prijateljima, poruke obrisane samo za mene |
| `prijateljstva` | Zahtevi za prijateljstvo i prihvaćeni prijatelji |
| `ocene` | Zvezdice, pohvale i komentar, jednom po grupi |
| `obavestenja` | Zvonce |
| `prijave`, `mod_dnevnik` | Prijave moderatorima i dnevnik moderacije |

Brisanje naloga kaskadno briše njegove podatke (`ON DELETE CASCADE`). Baza sama odbija besmislene redove (`CHECK` ograničenja, npr. ocena 1–5, ocena sebi, nepoznat nivo), i kad se zaobiđe API.

---

## Bezbednost

| Mera | Kako |
|---|---|
| **Anonimnost** | U javnim spiskovima se vraćaju samo šifre. Ime, škola i kontakt samo drugoj strani u otključanom mentorstvu, ime i prihvaćenom prijatelju, mejl nikad. Link dokaza znanja vidi samo moderacija. |
| **Lozinke** | PBKDF2-HMAC-SHA256, 600 000 iteracija (preporuka OWASP-a), nasumična so po korisniku |
| **Pogađanje lozinke** | Posle 10 pogrešnih prijava na isti nalog za 15 minuta prijava se blokira na 15 minuta |
| **Kod na email** | 6 cifara, važi 10 minuta, najviše 5 pokušaja, novi najranije posle 60 s. U bazi samo heš |
| **Tokeni** | Nasumični (`secrets.token_urlsafe`), u bazi samo SHA-256 heš. Sesija ističe posle 30 dana |
| **Poređenje** | `hmac.compare_digest` za lozinke i kodove (otporno na timing napade) |
| **Slanje emailova** | Limit po adresi na sat i dnevni limit za ceo sajt, zaštita EmailJS kvote |
| **Prilozi** | Samo PDF i PPTX, do 10 MB, najviše 5 po kursu; server proverava i sam sadržaj fajla, ne samo ekstenziju |
| **Poeni bez varanja** | Održan čas potvrđuje učenik, a ne mentor. Ocene jednog učenika se broje jednom. Nov mentor najviše 2 učenika |
| **Vlasništvo** | Korisnik se uvek uzima iz tokena, nikad iz tela zahteva. Menjati i brisati za sve se može samo svoje |
| **Uloge** | Admini samo iz `ADMIN_EMAILS` na serveru, moderatore postavlja admin. Uloga se proverava na serveru na svakoj ruti moderacije |
| **Ban** | Banovan korisnik ne može da se prijavi i ne pojavljuje se u spiskovima |
| **CORS** | API prihvata zahteve samo sa domena sajta (`localhost` samo uz `DEV=1`) |
| **Spam** | Najviše 5 otvorenih signala po nalogu (svaki obaveštava sve mentore iz oblasti), najviše 10 prijava dnevno |
| **Zaglavlja sajta** | HTTPS obavezan (HSTS), sajt se ne može ugraditi u tuđu stranu (`X-Frame-Options`, `frame-ancestors`), `nosniff` |
| **XSS** | Sav tekst korisnika ide kroz `esc()` pre ubacivanja u stranu; linkovi su dozvoljeni samo kao `http(s)://` |
| **Tajne** | `.env` je u `.gitignore`. EmailJS i FTP ključevi postoje samo u Render Environment i GitHub Secrets |
| **API dokumentacija** | `/docs` radi samo lokalno (`DEV=1`) |

---

## Testovi

```bash
cd back
python test_api.py           # ceo tok na privremenoj bazi → „SVI API TESTOVI PROŠLI“
python test_ogranicenja.py   # baza odbija besmislene redove → „SVA OGRANIČENJA RADE“
python test_slicnost.py      # 36 pitanja za arhivu → „SLIČNOST RADI“
```

`test_api.py` prolazi registraciju, anketu, dokaz znanja, signale, mentorstvo, termine, poruke, ocene i poene, radionice, kurseve sa prilozima, prijatelje, obaveštenja, moderaciju i privatnost (da se ime i mejl ne vide gde ne treba).

### Test opterećenja (50, 100 i 150 korisnika istovremeno)

`test_opterecenja.py` pušta N korisnika (pola učenika, pola mentora) da **u istom trenutku** prođu ceo tok: anketa → pregled strana (6 zahteva po korisniku) → slični signali i slanje signala → mentor prihvata signal sa table, učenik potvrđuje → obe strane šalju po 3 poruke i čitaju razgovor. Server je jedan uvicorn proces na PostgreSQL-u, kao na Render-u; produkcija se ne dira.

```bash
DATABASE_URL=postgresql+psycopg://... uvicorn main:app --port 8000
DATABASE_URL=postgresql+psycopg://... python test_opterecenja.py --korisnici 50,100,150
```

Rezultat (13. 12. 2026, laptop i7-1185G7, lokalni PostgreSQL 16):

| Korisnika istovremeno | Zahteva | Trajanje | Prosek | p95 | Greške |
|---|---|---|---|---|---|
| 50 | 825 | 6,0 s | 596 ms | 1,8 s | **0** |
| 100 | 1650 | 13,7 s | 1,3 s | 4,6 s | **0** |
| 150 | 2475 | 23,8 s | 2,1 s | 6,7 s | **0** |

Svih 150 korisnika klikne u istoj sekundi (900 zahteva samo za pregled), pa je ovo najgori slučaj. Pojedinačni zahtev traje 10–30 ms.

Šta je test našao i popravljeno je:
- **Zaglavljivanje servera** već na 50 korisnika: svi zahtevi su čekali konekciju iz bazena, a konekcije su držali zahtevi koji čekaju slobodnu nit. Sada najviše 30 zahteva radi istovremeno (`RedZahteva` u `main.py`), a bazen ima 50 konekcija.
- **Poruka je padala (500)** kad druga strana u istom trenutku otvori razgovor. Obaveštenje se sada menja jednim `UPDATE`-om.
- **Spisak mentora, tabla i slanje signala** su radili poseban upit za svakog mentora ili signal. Sada se podaci učitavaju unapred, a poeni na karticama se keširaju 30 s. Rezultat: 150 korisnika je ranije trajalo 79 s uz stotine grešaka, a sada 24 s bez greške.

---

## Objava i automatsko ažuriranje

Svaki `git push` na granu **`main`** sam objavljuje novu verziju, bez ikakvog ručnog koraka.

```mermaid
flowchart LR
    G[git push na main] --> A{Šta je promenjeno?}
    A -->|front/| GA[GitHub Actions] -->|FTP| L[Loopia<br/>www.mentorhub.website]
    A -->|back/ ili render.yaml| R[Render] -->|build + restart| API[mentorhub-api]
```

### Frontend → Loopia

Workflow [`.github/workflows/deploy-front.yml`](.github/workflows/deploy-front.yml) šalje folder `front/` na Loopia hosting preko FTP-a i na CSS i JS dodaje `?v=<commit>`, pa browser uvek dobije novu verziju.

Potrebne tajne u **GitHub → Settings → Secrets and variables → Actions**:

| Tajna | Vrednost |
|---|---|
| `FTP_SERVER` | adresa Loopia FTP servera |
| `FTP_USERNAME` | FTP korisničko ime |
| `FTP_PASSWORD` | FTP lozinka |

Objava može i ručno: **Actions → Objava frontenda na Loopiu → Run workflow**.

### Backend i baza → Render

[`render.yaml`](render.yaml) je Render Blueprint koji opisuje PostgreSQL bazu `mentorhub-db` i web servis `mentorhub-api` (region Frankfurt) i povezuje ih (`DATABASE_URL`). Prvo podešavanje: **Render → New → Blueprint → izaberi repozitorijum → Apply**, pa u Environment upisati EmailJS ključeve i `ADMIN_EMAILS`. Posle toga Render sam objavljuje svaki push na `main`.

Demo sadržaj za prezentaciju (nalog mora imati odobren dokaz znanja, lozinka se kuca u terminalu):

```bash
cd back
python demo_podaci.py --api https://mentorhub-api-ymwb.onrender.com --email TVOJ_MEJL
```

> **Napomena o besplatnom planu:** backend se uspavljuje posle 15 minuta bez posetilaca (zato `budi-server.yml` šalje ping na 5 minuta), a besplatna baza na Renderu traje 30 dana.

---

<div align="center">

Napravljeno za učenike koji se stide da pitaju i mentore koji vole da objasne.

**[www.mentorhub.website](https://www.mentorhub.website)**

</div>
