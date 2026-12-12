# Mentorstvo 2.0

Platforma za srednjoškolce i studente: AI spaja učenika i mentora po znanju, osobinama i energiji, a identitet se otkriva tek kad oboje prihvate (Blind Matching).

## Sadržaj

- [Funkcionalnosti](#funkcionalnosti)
- [Struktura projekta](#struktura-projekta)
- [Pokretanje lokalno](#pokretanje-lokalno)
- [Promenljive okruženja](#promenljive-okruženja)
- [API](#api)
- [Model podataka](#model-podataka)
- [Objava](#objava)

---

## Funkcionalnosti

- **Blind AI Matching**: mentori se prikazuju samo pod šifrom (npr. `M-7F3K`), sa veštinama i stilom rada. Ime, škola i grad se ne vide.
- **Obostrano prihvatanje**: kad i učenik i mentor prihvate, kontakt se otključava i dogovara se prvi termin.
- **Skill & Vibe profil**: anketa (oblasti, nivo, stil učenja, tempo, energija).
- **Signali**: učenik opiše gde je zapeo, a signal ide na tablu mentora te oblasti.
- **Grupne radionice**: jedan mentor i 4–6 učenika sličnog nivoa.
- **Dva moda**: isti nalog radi kao Učenik ili kao Mentor.

Matching je za sada heuristika (`skor()` u `back/main.py`). AI može da je zameni bez promene šeme.

---

## Struktura projekta

```
hzs9-finale-principi/
├── front/                      # statički sajt (Loopia, www.mentorhub.website)
│   ├── index.html              # početna: Blind Matching, oblasti, funkcije
│   ├── anketa.html             # anketa u 3 koraka → Skill & Vibe profil
│   ├── istrazi.html            # Istraži (Mod Učenik) / Tabla signala (Mod Mentor)
│   ├── grupe.html              # grupne radionice
│   ├── nalog.html              # prijava, registracija, moj nalog
│   ├── admin.html              # admin panel (moderatori i admini)
│   ├── .htaccess               # podešavanja za Loopia (Apache)
│   ├── css/style.css
│   ├── img/favicon.svg
│   └── js/
│       ├── app.js              # zajedničko: poziv API-ja, prijava, mod, prozori (ocena, provera znanja)
│       ├── data.js             # oblasti, nivoi, stilovi, razlozi poklapanja
│       ├── anketa.js
│       ├── istrazi.js
│       ├── admin.js
│       ├── grupe.js
│       └── nalog.js
│
├── back/                       # FastAPI backend
│   ├── main.py                 # aplikacija i sve rute
│   ├── models.py               # SQLAlchemy modeli (tabele)
│   ├── schemas.py              # Pydantic šeme (ulaz i izlaz API-ja)
│   ├── database.py             # konekcija na bazu
│   ├── posta.py                # slanje koda na email preko EmailJS-a
│   ├── pitanja.py              # pitanja za mini-test (tačni odgovori samo na serveru)
│   ├── test_api.py             # test celog toka na SQLite bazi
│   ├── requirements.txt
│   └── .env.example            # primer podešavanja
│
├── .github/workflows/
│   ├── deploy-front.yml        # automatska objava front/ na Loopiu (FTP)
│   └── budi-server.yml         # ping backenda na 5 min da Render ne zaspi
└── render.yaml                 # Render Blueprint: baza + backend
```

---

## Pokretanje lokalno

### Šta ti treba

- Python 3.12 ili noviji
- PostgreSQL
- Git

### 1. Kloniraj repozitorijum

```bash
git clone https://github.com/artemErmolin28/hzs9-finale-principi.git
cd hzs9-finale-principi
```

### 2. Napravi bazu

```bash
createdb mentorstvo
```

### 3. Pokreni backend

```bash
cd back
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
```

U `.env` upiši adresu baze, a za lokalni rad stavi `DEV=1`.

```bash
uvicorn main:app --reload
```

Backend radi na **http://localhost:8000**. Uz `DEV=1` dokumentacija API-ja je na **http://localhost:8000/docs**. Tabele i osam oblasti se prave same pri pokretanju.

Brzo probanje bez PostgreSQL-a: `DATABASE_URL=sqlite:///lokalno.db uvicorn main:app --reload`. Test celog toka: `python test_api.py`.

### 4. Pokreni frontend

U drugom terminalu:

```bash
npx serve front -l 3000
```

Otvori **http://localhost:3000**. Sajt koristi adrese bez `.html` (`/nalog`, `/istrazi`); na Loopia to radi `front/.htaccess`, a lokalno `serve`. Običan `python3 -m http.server` ne zna za njih, pa tamo otvaraj `/nalog.html`. Backend prihvata zahteve sa `localhost`-a na bilo kom portu.

---

## Promenljive okruženja

| Promenljiva | Primer | Opis |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/mentorstvo` | adresa PostgreSQL baze |
| `CORS_ORIGINS` | `https://www.mentorhub.website` | domeni koji smeju da zovu API, odvojeni zarezom (localhost je uvek dozvoljen) |
| `DEV` | `1` | `/docs` je dostupan samo uz `DEV=1` |
| `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY` | iz EmailJS naloga | slanje koda za potvrdu emaila pri registraciji; bez njih (i sa `DEV=1`) kod se ispiše u konzolu |
| `ADMIN_EMAILS` | `ana@gmail.com,marko@gmail.com` | nalozi koji na mentorskoj tabli potvrđuju ili odbijaju poslate sertifikate |

---

## Poeni i ocene mentora

Dve odvojene stvari:

- **Ocena** je ono što učenik da posle časa ili radionice: 1–5 zvezdica, pohvale i komentar. Na kartici mentora piše prosek, npr. ★ 4.7 (12), tek kad mentor ima bar 3 ocene. Ocena ne menja poene.
- **Poeni** dolaze od rada mentora i određuju nivo:

| Šta mentor uradi | Poeni |
|---|---|
| Održan čas 1 na 1 (mentorstvo završeno) | +20 |
| Svaki učenik na održanoj radionici | +10 |
| Potvrđena oblast (mini-test ili sertifikat) | +50 |
| Signal prihvaćen za manje od 24 h | +5 |

Nivoi: Novi mentor (0), Iskusni (200), Pro (600), Elitni (1500).

Primer: Mila položi mini-test iz IT-a (+50), održi 8 časova (+160) i jednu radionicu sa 5 učenika (+50). Ima 260 poena, pa je **Iskusni mentor**. Učenici su joj dali 5, 5, 4 i 5, pa joj na kartici stoji ★ 4.8 (4).

## Uloge i admin panel

| Uloga | Ko | Šta može |
|---|---|---|
| Korisnik | svako posle registracije | sve obično; prijavljuje druge korisnike (zastavica na kartici) |
| Moderator | postavlja ga admin u panelu | admin panel: ban/skidanje bana korisnicima, prijave, sertifikati, uklanjanje signala i radionica, dnevnik |
| Admin | email-ovi iz `ADMIN_EMAILS` | sve što moderator, plus postavlja moderatore i briše naloge |

Banovan korisnik ne može da se prijavi (vidi razlog i do kad traje), a njegovi mentori, signali i radionice se ne vide. Admin panel je na **/admin**.

## API

Rute koje traže prijavu primaju zaglavlje `Authorization: Bearer <token>`. Token se dobija pri registraciji ili prijavi i važi 30 dana.

| Metod | Putanja | Šta radi |
|---|---|---|
| POST | `/auth/registracija` | pravi nepotvrđen nalog i šalje kod od 6 cifara na email |
| POST | `/auth/potvrdi`, `/auth/kod-ponovo` | kod → token / novi kod (najranije posle minut) |
| POST | `/auth/prijava` | potvrđen nalog dobija token, nepotvrđen novi kod |
| POST | `/auth/odjava` | briše sesiju |
| GET / PATCH / DELETE | `/auth/ja` | moj nalog (sa ličnim podacima) |
| PUT | `/auth/ja/mod` | prekidač `ucenik` / `mentor` |
| GET | `/oblasti` | osam oblasti talenata |
| PUT | `/anketa` | veštine (`uci`/`predaje`, nivo) i vibe profil |
| POST | `/anketa/verifikacija` | mentor šalje link ka sertifikatu (čeka admina) |
| GET / POST | `/provera/{oblast}` | mini-test: pitanja bez tačnih odgovora / predaja odgovora (2 od 3 potvrđuje oblast) |
| GET / POST | `/admin/verifikacije`, `/admin/verifikacije/{id}` | moderator vidi i rešava poslate sertifikate |
| POST | `/prijave` | korisnik prijavljuje drugog korisnika (po šifri) moderatorima |
| GET | `/admin/statistika`, `/admin/korisnici?q=&samo_banovani=`, `/admin/prijave`, `/admin/dnevnik` | admin panel (moderator i admin) |
| POST / DELETE | `/admin/korisnici/{id}/ban` | ban na N dana ili trajno / skidanje bana |
| PUT | `/admin/korisnici/{id}/uloga` | samo admin: `korisnik` ↔ `moderator` |
| DELETE | `/admin/korisnici/{id}`, `/admin/signali/{id}`, `/admin/radionice/{id}` | brisanje naloga (admin), uklanjanje signala i radionica (moderator) |
| POST | `/admin/prijave/{id}/odbaci` | odbacuje prijavu |
| GET | `/poeni` | pravila za poene i nivoe mentora |
| GET | `/mentori?oblast=&nivo=&stil=&samo_verifikovani=` | anonimni mentori sa poenima i prosekom ocena; prijavljenom i skor |
| POST | `/signali` | učenik šalje signal |
| GET | `/signali/moji`, `/signali/tabla` | moji signali / tabla mentora |
| POST | `/signali/{id}/prihvati`, `/signali/{id}/otkazi` | mentor prihvata / učenik otkazuje |
| GET / POST | `/mentorstva` | moja mentorstva / zahtev mentoru po šifri |
| GET | `/mentorstva/{id}` | detalji; kontakt druge strane samo kad je otključano |
| POST | `/mentorstva/{id}/prihvati`, `/odbij`, `/zavrsi` | obostrano prihvatanje otključava kontakt; `zavrsi` = čas održan |
| POST | `/mentorstva/{id}/ocena` | učenik ocenjuje mentora (1–5, pohvale, komentar), jednom, posle završenog |
| POST | `/mentorstva/{id}/termini`, `.../termini/{tid}/potvrdi` | dogovor termina |
| GET / POST | `/radionice` | radionice; pravi ih samo mentor te oblasti |
| POST / DELETE | `/radionice/{id}/prijava` | prijava / odjava (link vide samo mentor i prijavljeni) |
| POST | `/radionice/{id}/odrzana`, `/radionice/{id}/ocena` | mentor označava održanu / učesnik ocenjuje |

---

## Model podataka

```mermaid
erDiagram
    USERS ||--o{ SESIJE : ima
    USERS ||--o{ VESTINE : "uči / predaje"
    USERS ||--o| VIBE_PROFILI : ima
    OBLASTI ||--o{ VESTINE : ""
    USERS ||--o{ SIGNALI : šalje
    OBLASTI ||--o{ SIGNALI : ""
    USERS ||--o{ MENTORSTVA : "učenik / mentor"
    SIGNALI |o--o| MENTORSTVA : pokreće
    MENTORSTVA ||--o{ TERMINI : ima
    USERS ||--o{ RADIONICE : vodi
    OBLASTI ||--o{ RADIONICE : ""
    RADIONICE ||--o{ UCESNICI : ""
    USERS ||--o{ UCESNICI : učestvuje
```

| Tabela | Šta čuva |
|---|---|
| `users` | Nalog: email, heš lozinke, ime, grad, škola, kontakt (privatno), javna šifra `anon_code`, mod `ucenik`/`mentor` |
| `sesije` | Heševi tokena aktivnih sesija |
| `oblasti` | Osam oblasti talenata (seed) |
| `vestine` | Šta korisnik `uci` ili `predaje`, nivo, teme i verifikacija (`nema`, `ceka`, `potvrdjena`, `odbijena`) |
| `vibe_profili` | Stil učenja, tempo, energija, ciljevi, sažetak |
| `signali` | Gde je učenik zapeo; status `otvoren`, `preuzet`, `zatvoren` ili `otkazan` |
| `mentorstva` | Par učenik–mentor: ko je pokrenuo, skor, ko je prihvatio, `otkljucano_at`; status `ceka`, `aktivno`, `odbijeno` ili `zavrseno` |
| `termini` | Dogovoreni termini mentorstva |
| `radionice`, `ucesnici` | Grupne radionice i prijave na njih; status `otvorena`, `popunjena`, `odrzana` ili `otkazana` |
| `ocene` | Ocena učenika mentoru posle mentorstva ili radionice: zvezdice 1–5, pohvale, komentar |
| `kodovi` | Heš koda za potvrdu emaila (važi 10 min, 5 pokušaja) |
| `prijave` | Prijave korisnika moderatorima; status `otvorena`, `resena` ili `odbacena` |
| `mod_dnevnik` | Ko je koga banovao, kome promenio ulogu, šta uklonio |

Ime, email, grad, škola i kontakt se nikad ne vraćaju u javnim spiskovima. Drugoj strani se prikazuju tek kad oboje prihvate mentorstvo.

Brisanje naloga kaskadno briše sesije, veštine, profil, signale, mentorstva i prijave na radionice (`ON DELETE CASCADE`).

---

## Objava

| Deo | Gde | Kako |
|---|---|---|
| Frontend | Loopia, **www.mentorhub.website** | `.github/workflows/deploy-front.yml` šalje `front/` preko FTP-a |
| Backend i baza | Render, region Frankfurt | [`render.yaml`](render.yaml): PostgreSQL baza i web servis, povezani preko `DATABASE_URL` |

Baza i backend su namerno na istom mestu: povezuju se preko interne mreže Render-a, bez kašnjenja kroz internet.

### Backend i baza → Render

Prvo podešavanje: **Render → New → Blueprint → izaberi repozitorijum → Apply**. Render pravi bazu `mentorhub-db` i servis `mentorhub-api` i sam upisuje `DATABASE_URL`. Posle toga svaki push na granu iz `render.yaml` (`branch`) automatski objavljuje novu verziju.

Ako Render dodeli drugu adresu od `https://mentorhub-api.onrender.com`, upiši je kao promenljivu `API_URL` u **GitHub → Settings → Secrets and variables → Actions → Variables**. Zakazani ping (`budi-server.yml`) radi tek kad je na grani `main`.

> **Napomena o besplatnom planu:** backend se uspavljuje posle 15 minuta bez posetilaca, pa prvi zahtev posle toga traje do ~50 s (ping to sprečava). Besplatna baza na Renderu traje 30 dana od pravljenja.
