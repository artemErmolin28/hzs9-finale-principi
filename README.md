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
- **Signali**: učenik opiše gde je zapeo, a signal vide samo mentori sa potvrđenom tom oblašću.
- **Termini i poruke**: mentor predlaže 1–3 termina (online ili uživo), učenik bira; poruke u mentorstvu; „Dodaj u kalendar“.
- **Grupne radionice**: do 50 mesta; tačno vreme, link i uputstvo se otključavaju tek posle prijave.
- **Kursevi i vodiči**: mentor objavljuje kurs sa pisanim vodičem i PDF/PPTX prilozima; učenici čija se anketa poklapa dobijaju obaveštenje.
- **Javni profil mentora** `/mentor?code=M-XXXX`: oblasti, poeni, utisci, kursevi i radionice, bez imena.
- **Obaveštenja** (zvonce): kurs, mentorstvo, termin, poruka.
- **Dva moda**: isti nalog radi kao Učenik ili kao Mentor.

Matching je za sada heuristika (`skor()` u `back/main.py`). AI može da je zameni bez promene šeme.

---

## Struktura projekta

```
hzs9-finale-principi/
├── front/                      # statički sajt (Loopia, www.mentorhub.website)
│   ├── index.html              # početna: brojke sa /javno/statistika, 9 oblasti → /kursevi?oblast=
│   ├── signali.html            # Mod Učenik: mentori, signali, mentorstva / Mod Mentor: tabla signala i učenici
│   ├── grupe.html              # grupne radionice
│   ├── kursevi.html            # kursevi i vodiči
│   ├── mentor.html             # javni anonimni profil mentora (/mentor?code=M-XXXX)
│   ├── anketa.html             # anketa u 3 koraka (oblasti, nivo, stil)
│   ├── nalog.html              # prijava, registracija, moj nalog
│   ├── admin.html              # admin panel (moderatori i admini)
│   ├── .htaccess               # adrese bez .html, /istrazi → /signali, keš
│   ├── robots.txt, sitemap.xml
│   ├── css/style.css           # jedan fajl, tamna tema pod :root[data-theme="dark"]
│   ├── img/                    # favicon.svg, og.png
│   └── js/
│       ├── app.js              # zajedničko: api(), prijava, mod, meni, zvonce, prozori (ocena, dokaz znanja)
│       ├── data.js             # oblasti, teme, nivoi, stilovi
│       └── signali.js, grupe.js, kursevi.js, mentor.js, anketa.js, nalog.js, admin.js
│
├── back/                       # FastAPI backend
│   ├── main.py                 # aplikacija i sve rute
│   ├── models.py               # SQLAlchemy modeli (tabele)
│   ├── schemas.py              # Pydantic šeme (ulaz i izlaz API-ja)
│   ├── database.py             # konekcija na bazu
│   ├── posta.py                # slanje koda na email preko EmailJS-a
│   ├── slicnost.py             # Arhiva signala: prepoznavanje sličnog pitanja i pretraga (bez AI-ja)
│   ├── test_slicnost.py        # 36 pitanja koja moraju / ne smeju da se poklope
│   ├── test_api.py             # test celog toka na SQLite bazi
│   ├── demo_podaci.py          # demo kursevi i radionice za prezentaciju
│   ├── demo/                   # PDF i PPTX za demo kurseve
│   ├── requirements.txt
│   └── .env.example            # primer podešavanja
│
├── CLAUDE.md                   # stanje projekta i pravila rada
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

Backend radi na **http://localhost:8000**. Uz `DEV=1` dokumentacija API-ja je na **http://localhost:8000/docs**. Tabele i devet oblasti se prave same pri pokretanju.

Brzo probanje bez PostgreSQL-a: `DATABASE_URL=sqlite:///lokalno.db uvicorn main:app --reload`. Test celog toka: `python test_api.py`.

### 4. Pokreni frontend

U drugom terminalu:

```bash
npx serve front -l 3000
```

Otvori **http://localhost:3000**. Sajt koristi adrese bez `.html` (`/nalog`, `/signali`); na Loopia to radi `front/.htaccess`, a lokalno `serve`. Običan `python3 -m http.server` ne zna za njih, pa tamo otvaraj `/nalog.html`, `/signali.html` itd. Backend prihvata zahteve sa `localhost`-a na bilo kom portu.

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

- **Ocena** je ono što učenik da posle prvog održanog časa ili radionice: 1–5 zvezdica, pohvale i komentar. Na kartici mentora piše prosek, npr. ★ 4.7 (12), tek kad mentor ima bar 3 ocene. Ocena ne menja poene.
- **Dokaz znanja je opcionalan**: GitHub, portfolio, sertifikat ili drugi link. Link vidi samo admin (otkrio bi identitet); učenici vide bedž „Proveren GitHub“ i sl. Admin pri odobravanju bira poene (obično 50).
- **Nov mentor** (bez odobrenog dokaza i bez dobrih ocena) prima signale i zahteve, ali ima najviše **2 učenika istovremeno**. Ograničenje nestaje uz odobren dokaz ili 3 ocene sa prosekom 4+ (bedž „Potvrđen od učenika“). Kurs i radionicu vodi tek tada.
- **Poeni** dolaze od rada i od ocena učenika i određuju nivo:

| Za šta | Poeni |
|---|---|
| Ocena 5 ★ / 4 ★ / 3 ★ (svaki učenik se broji jednom, poslednjom ocenom) | +20 / +10 / +5 |
| Održan čas 1 na 1 (potvrđuje učenik) | +20 |
| Svaki učenik koji oceni održanu radionicu | +10 |
| Odobren dokaz znanja (admin bira, obično) | +50 |
| Signal prihvaćen za manje od 24 h | +5 |

Nivoi: Novi mentor (0), Iskusni (200), Pro (600), Elitni (1500).

Primer: Mila doda GitHub i admin ga odobri (+50), održi 6 časova sa 4 učenika (+120), a ti učenici joj daju 5, 5, 4 i 5 (+70). Ima 240 poena, pa je **Iskusni mentor**, a na kartici joj stoji ★ 4.75 (4).

## Uloge i admin panel

| Uloga | Ko | Šta može |
|---|---|---|
| Korisnik | svako posle registracije | sve obično; prijavljuje druge korisnike (zastavica na kartici) |
| Moderator | postavlja ga admin u panelu | admin panel: ban/skidanje bana korisnicima, prijave, sertifikati, uklanjanje signala, radionica i kurseva, dnevnik |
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
| GET | `/oblasti` | devet oblasti talenata |
| PUT | `/anketa` | veštine (`uci`/`predaje`, nivo) i vibe profil |
| POST | `/anketa/verifikacija` | mentor šalje link ka sertifikatu (čeka admina) |
| GET / POST | `/admin/verifikacije`, `/admin/verifikacije/{id}` | moderator vidi i rešava poslate sertifikate |
| POST | `/prijave` | korisnik prijavljuje drugog korisnika (po šifri) moderatorima |
| GET | `/admin/statistika`, `/admin/korisnici?q=&samo_banovani=`, `/admin/prijave`, `/admin/dnevnik` | admin panel (moderator i admin) |
| POST / DELETE | `/admin/korisnici/{id}/ban` | ban na N dana ili trajno / skidanje bana |
| PUT | `/admin/korisnici/{id}/uloga` | samo admin: `korisnik` ↔ `moderator` |
| DELETE | `/admin/korisnici/{id}`, `/admin/signali/{id}`, `/admin/radionice/{id}` | brisanje naloga (admin), uklanjanje signala i radionica (moderator) |
| POST | `/admin/prijave/{id}/odbaci` | odbacuje prijavu |
| GET | `/poeni` | pravila za poene i nivoe mentora |
| GET | `/mentori?oblast=&nivo=&stil=&samo_verifikovani=` | anonimni mentori sa poenima i prosekom ocena; prijavljenom i skor |
| GET | `/mentori/{code}` | javni profil mentora: oblasti, poeni, časovi, utisci, kursevi, radionice |
| GET | `/javno/statistika` | brojke za početnu |
| POST | `/signali` | učenik šalje signal |
| GET | `/signali/moji`, `/signali/tabla` | moji signali / tabla mentora |
| POST | `/signali/{id}/prihvati`, `/signali/{id}/otkazi` | mentor prihvata / učenik otkazuje |
| GET | `/arhiva?q=&oblast=` | Arhiva signala: rešeni signali pod šiframa, pretraga bez obzira na kvačice |
| POST | `/arhiva/slicni` | najsličniji rešeni signali dok učenik piše novi (najviše 3, od 50%), sa rečima koje su se poklopile |
| DELETE | `/arhiva/{id}` | učenik ili mentor tog mentorstva povlači upis, moderator bilo koji |
| POST | `/mentorstva/{id}/zavrsi` | završetak; mentor može da pošalje `problem` i `resenje` za Arhivu |
| GET / POST | `/mentorstva` | moja mentorstva / zahtev mentoru po šifri |
| GET | `/mentorstva/{id}` | detalji; kontakt druge strane samo kad je otključano |
| POST | `/mentorstva/{id}/prihvati`, `/odbij`, `/zavrsi` | obostrano prihvatanje otključava kontakt; `zavrsi` = završi mentorstvo |
| POST | `/mentorstva/{id}/ocena` | učenik ocenjuje mentora (1–5, pohvale, komentar), jednom, posle prvog održanog časa |
| POST | `/mentorstva/{id}/termini` | mentor predlaže 1–3 termina (online/uživo, link ili mesto) |
| POST | `.../termini/odbij`, `.../termini/{tid}/potvrdi`, `.../otkazi` | učenik odbija sve (sa porukom) / bira jedan; otkazivanje |
| POST | `.../termini/{tid}/odrzan` | čas je održan (+20 poena mentoru) |
| GET / POST | `/mentorstva/{id}/poruke` | poruke u mentorstvu |
| GET / POST | `/radionice` | radionice; pravi ih samo mentor te oblasti |
| POST / DELETE | `/radionice/{id}/prijava` | prijava / odjava (link vide samo mentor i prijavljeni) |
| POST | `/radionice/{id}/odrzana`, `/radionice/{id}/ocena` | mentor označava održanu / učesnik ocenjuje |
| GET / POST | `/kursevi` | kursevi; objavljuje mentor sa odobrenim dokazom ili 3 dobre ocene |
| POST / DELETE | `/kursevi/{id}/upis` | upis / ispis |
| DELETE | `/kursevi/{id}` | uklanjanje kursa (autor ili moderator) |
| POST | `/kursevi/{id}/fajlovi` | prilog `.pdf`/`.pptx`, do 10 MB, najviše 5 po kursu |
| GET / DELETE | `/kursevi/fajlovi/{fid}` | preuzimanje / brisanje priloga |
| GET | `/obavestenja` | moja obaveštenja (zvonce) |
| POST | `/obavestenja/procitana` | sva označi kao pročitana |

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
    MENTORSTVA ||--o{ PORUKE : ima
    USERS ||--o{ KURSEVI : objavljuje
    KURSEVI ||--o{ KURS_FAJLOVI : ima
    KURSEVI ||--o{ KURS_UPISI : ""
    USERS ||--o{ OBAVESTENJA : prima
```

| Tabela | Šta čuva |
|---|---|
| `users` | Nalog: email, heš lozinke, ime, grad, škola, kontakt (privatno), javna šifra `anon_code`, mod `ucenik`/`mentor` |
| `sesije` | Heševi tokena aktivnih sesija |
| `oblasti` | Devet oblasti talenata (seed) |
| `vestine` | Šta korisnik `uci` ili `predaje`, nivo, teme i verifikacija (`nema`, `ceka`, `potvrdjena`, `odbijena`) |
| `vibe_profili` | Stil učenja, tempo, energija, ciljevi, sažetak |
| `signali` | Gde je učenik zapeo; status `otvoren`, `preuzet`, `zatvoren` ili `otkazan` |
| `arhiva_signala` | Rešen signal: problem, rešenje mentora, šifre (bez imena); 5 primera se upiše u praznu bazu |
| `mentorstva` | Par učenik–mentor: ko je pokrenuo, skor, ko je prihvatio, `otkljucano_at`; status `ceka`, `aktivno`, `odbijeno` ili `zavrseno` |
| `termini` | Predloženi i dogovoreni termini: vreme, `nacin` (online/uživo), `mesto` ili link |
| `poruke` | Poruke unutar mentorstva |
| `radionice`, `ucesnici` | Grupne radionice (sa `uputstvo` za pripremu) i prijave na njih; status `otvorena`, `popunjena`, `odrzana` ili `otkazana` |
| `ocene` | Ocena učenika mentoru posle mentorstva ili radionice: zvezdice 1–5, pohvale, komentar |
| `kodovi` | Heš koda za potvrdu emaila (važi 10 min, 5 pokušaja) |
| `prijave` | Prijave korisnika moderatorima; status `otvorena`, `resena` ili `odbacena` |
| `mod_dnevnik` | Ko je koga banovao, kome promenio ulogu, šta uklonio |
| `kursevi`, `kurs_upisi` | Kursevi mentora (teme, nivo, stil, pisani `vodic`) i upisi učenika |
| `kurs_fajlovi` | PDF/PPTX prilozi kurseva, čuvaju se u bazi jer se disk na Renderu briše pri deployu |
| `obavestenja` | Zvonce: `tip` (kurs, mentorstvo, termin, poruka), tekst, veza na kurs ili mentorstvo, pročitano |

Ime, email, grad, škola i kontakt se nikad ne vraćaju u javnim spiskovima. Drugoj strani se prikazuju tek kad oboje prihvate mentorstvo.

Brisanje naloga kaskadno briše sesije, veštine, profil, signale, mentorstva (sa terminima i porukama), prijave na radionice, kurseve i obaveštenja (`ON DELETE CASCADE`).

---

## Objava

| Deo | Gde | Kako |
|---|---|---|
| Frontend | Loopia, **www.mentorhub.website** | `.github/workflows/deploy-front.yml` šalje `front/` preko FTP-a |
| Backend i baza | Render, region Frankfurt | [`render.yaml`](render.yaml): PostgreSQL baza i web servis, povezani preko `DATABASE_URL` |

Baza i backend su namerno na istom mestu: povezuju se preko interne mreže Render-a, bez kašnjenja kroz internet.

### Backend i baza → Render

Prvo podešavanje: **Render → New → Blueprint → izaberi repozitorijum → Apply**. Render pravi bazu `mentorhub-db` i servis `mentorhub-api` i sam upisuje `DATABASE_URL`. Posle toga svaki push na granu iz `render.yaml` (`branch`) automatski objavljuje novu verziju.

Backend je na `https://mentorhub-api-ymwb.onrender.com` (upisano u `front/js/app.js`). Ako Render dodeli drugu adresu, upiši je kao promenljivu `API_URL` u **GitHub → Settings → Secrets and variables → Actions → Variables**. Zakazani ping (`budi-server.yml`) radi tek kad je na grani `main`.

> **Napomena o besplatnom planu:** backend se uspavljuje posle 15 minuta bez posetilaca, pa prvi zahtev posle toga traje do ~50 s (ping to sprečava). Besplatna baza na Renderu traje 30 dana od pravljenja (trenutna ističe oko 11. 1. 2027) i ima limit od 1 GB, u koji ulaze i prilozi kurseva.
