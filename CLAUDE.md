# MentorHub (Mentorstvo 2.0)

Platforma za srednjoškolce i studente: učenik nalazi mentora po znanju i stilu učenja, a ne po imenu.
Svi se vide samo pod anonimnom šifrom (npr. `M-845P`); ime, škola i kontakt se otkrivaju tek kad
obe strane prihvate mentorstvo. Jedan nalog ima dve uloge: **Učenik** i **Mentor** (prekidač u vrhu).

- Sajt: https://www.mentorhub.website (Loopia)
- API: https://mentorhub-api-ymwb.onrender.com (Render, Frankfurt, besplatan plan)
- Repo: `artemErmolin28/hzs9-finale-principi` (commit-uju chodaa7 i artjom1312)

Stanje opisano ovde: 12. 12. 2026, `main` na commitu `053d0d1`.

---

## Pravila rada (obavezno)

- **Commit-uj kao `chodaa7`, bez ikakvog `Co-Authored-By` i bez pominjanja Claude-a** u commitu ili PR-u.
- Posle commita push na **obe** grane: `git push origin HEAD:main HEAD:frontend`. Sajt i backend se objavljuju **samo sa `main`**.
- Ako push na `main` bude odbijen (drug je u međuvremenu push-ovao), uradi `git merge origin/main`, ponovo pokreni testove, pa push. Bez force-push-a.
- Lokalni folder `/home/damjan/hakaton` se ume prebaciti na drugu granu dok radiš. Za veće izmene radi u posebnom `git worktree`-u na `origin/main`.
- **Lozinke i ključevi (FTP, EmailJS) nikad u kod ni u čat.** Idu samo u Render Environment ili GitHub Secrets.
- Frontend je **običan HTML/CSS/JS**: bez React-a, npm-a i build koraka.
- Sav tekst na sajtu je na srpskom (latinica). Ikonice su Lucide, bez emojija.
- Posle izmene pokreni `back/test_api.py`, a za vidljive promene pogledaj stranu u browseru (svetla i tamna tema, telefon).

---

## Tech stack

| Deo | Tehnologija |
|---|---|
| Frontend | HTML + CSS + vanilla JS, ikonice Lucide 0.469 (CDN), fontovi DM Sans + Bricolage Grotesque (Google Fonts) |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Pydantic 2, Uvicorn |
| Baza | PostgreSQL na Render-u (lokalno može SQLite) |
| Mejl | EmailJS (kod od 6 cifara pri registraciji) |
| Hosting | Loopia (front, Apache + `.htaccess`), Render (API + baza, `render.yaml`) |
| CI | GitHub Actions: `deploy-front.yml` (FTP na Loopiu), `budi-server.yml` (ping na 5 min da Render ne zaspi) |

---

## Struktura foldera

```
├── CLAUDE.md
├── README.md                 # opis za GitHub: funkcije, rute, tabele, objava
├── render.yaml               # Render Blueprint: baza mentorhub-db + servis mentorhub-api (grana main)
├── .github/workflows/
│   ├── deploy-front.yml      # push na main koji menja front/ → FTP na Loopiu; dodaje ?v=<sha> na CSS/JS
│   └── budi-server.yml       # cron */5: GET /oblasti
├── back/
│   ├── main.py               # SVE rute + pravila poena, skor poklapanja, ALTER-i pri pokretanju
│   ├── models.py             # SQLAlchemy tabele
│   ├── schemas.py            # Pydantic ulaz/izlaz
│   ├── database.py           # engine iz DATABASE_URL
│   ├── posta.py              # slanje koda preko EmailJS (bez ključeva i uz DEV=1: ispis u konzolu)
│   ├── slicnost.py           # Arhiva signala: prepoznavanje sličnog pitanja i pretraga (bez AI-ja)
│   ├── test_slicnost.py      # 36 pitanja koja moraju / ne smeju da se poklope → "SLIČNOST RADI"
│   ├── test_api.py           # test celog toka na privremenoj SQLite bazi
│   ├── demo_podaci.py        # puni demo kurseve i radionice kao TVOJ mentorski nalog
│   ├── demo/                 # PDF i PPTX za demo kurseve
│   ├── requirements.txt
│   └── .env.example
└── front/
    ├── index.html            # početna: hero, brojke sa /javno/statistika, 9 oblasti → /kursevi?oblast=
    ├── signali.html          # (bivše istrazi) učenik: mentori, signali, mentorstva; mentor: tabla signala i učenici
    ├── grupe.html            # grupne radionice
    ├── kursevi.html          # kursevi i vodiči
    ├── mentor.html           # javni anonimni profil mentora: /mentor?code=M-XXXX
    ├── anketa.html           # anketa u 3 koraka (oblasti, nivo, stil)
    ├── nalog.html            # prijava, registracija sa kodom, moj nalog
    ├── admin.html            # admin panel (moderator/admin)
    ├── .htaccess             # adrese bez .html, /istrazi → /signali, keš
    ├── robots.txt, sitemap.xml
    ├── img/                  # favicon.svg, og.png (slika za deljenje linka 1200×630)
    ├── css/style.css         # jedan fajl; tamna tema pod :root[data-theme="dark"]
    └── js/
        ├── app.js            # zajedničko: api(), me, prijava, mod, meni, zvonce, openModal, ocena, dokaz znanja, kolačići
        ├── data.js           # oblasti, teme, nivoi, stilovi
        ├── signali.js, grupe.js, kursevi.js, mentor.js, anketa.js, nalog.js, admin.js
```

### Obrasci u frontendu

- Svaka strana: `<main id="app">`, skripta definiše `render()` i poziva `start(render)`. `refresh()` ponovo crta.
- `api(path, {method, body})` šalje JSON sa tokenom; ako je `body` fajl (`Blob`), šalje sirove bajtove.
- Klikovi idu preko `data-*` atributa i jednog listener-a na `#app`.
- Prozori: `openModal({title, description, wide, onClose})` → `{body, draw, close}` (nativni `<dialog>`).
- Posle svakog crtanja `lucide.createIcons()` (radi `draw()`/`start()`).
- Helperi u `app.js`: `esc`, `ic`, `fmtDate`, `kadJe`, `gcalBtn`, `mentorHref`, `linkIfHttp`, `geoAvatar`, `catBadge`, `tagSpan`, `levelLabel`, `styleLabel`, `reportBtn`, `act`, `flash`.
- Tema: `localStorage.tema`, postavlja se u `<head>` pre CSS-a. Mod Učenik/Mentor: `me.mod` sa servera.
- API adresa: na `localhost` je `http://localhost:8000`, inače Render.

### Obrasci u backendu

- Tabele se prave same (`create_all`); nove kolone u postojećim tabelama se dodaju ručnim `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` na vrhu `main.py` (samo PostgreSQL).
- Vreme se čuva kao UTC bez zone (`sad()`, `u_utc()`), a šalje se sa zonom.
- Ime, mejl, škola i kontakt se nikad ne vraćaju u javnim spiskovima, samo drugoj strani u otključanom mentorstvu (a ime i prijatelju kad oboje prihvate prijateljstvo; mejl nikad).

---

## Pokretanje lokalno

```bash
# backend (SQLite, bez PostgreSQL-a)
cd back
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt httpx
DATABASE_URL=sqlite:///lokalno.db DEV=1 ADMIN_EMAILS=admin@x.rs uvicorn main:app --reload
# → http://localhost:8000 (uz DEV=1: /docs; kod za registraciju se ispiše u konzolu)

# frontend (drugi terminal, iz korena repoa)
npx serve front -l 3000          # zna adrese bez .html
# ili: python3 -m http.server 3000 -d front   (tada otvaraj /signali.html, /nalog.html …)

# testovi
cd back && python test_api.py    # mora da završi sa "SVI API TESTOVI PROŠLI"

# demo sadržaj za prezentaciju (nalog mora imati odobren dokaz znanja; lozinka se kuca u terminalu)
cd back && python demo_podaci.py --api https://mentorhub-api-ymwb.onrender.com --email TVOJ_MEJL
```

Promenljive okruženja: `DATABASE_URL`, `CORS_ORIGINS`, `DEV`, `ADMIN_EMAILS`, `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY` (vidi `back/.env.example`).

Objava: push na `main` → GitHub Actions šalje `front/` na Loopiu, Render sam povlači backend. Provera: `gh run list --branch main`, pa `curl` na sajt i API.

---

## Šta je završeno

**Nalozi i bezbednost**
- Registracija (ime, prezime, godine, kontakt) sa kodom na mejl (EmailJS), prijava, odjava, brisanje naloga; sesija traje 30 dana.
- Anonimna šifra `M-XXXX` i apstraktni avatar; krug sa inicijalima i padajući meni (nalog, anketa, admin, tema, odjava).
- Uloge korisnik / moderator / admin; admin panel: korisnici, ban na N dana ili trajno, prijave, sertifikati, uklanjanje signala/radionica/kurseva, dnevnik moderacije.
- Prijava korisnika moderatorima (zastavica na karticama).

**Učenik i mentor**
- Anketa u 3 koraka (oblasti, teme, nivo, stil učenja); „Nazad“ na prvom koraku vodi na početnu.
- Dokaz znanja mentora je opcionalan (GitHub, portfolio, sertifikat, link; link vidi samo admin, koji bira poene, obično 50). Nov mentor bez dokaza i bez 3 ocene sa prosekom 4+ ima najviše 2 učenika istovremeno i ne vodi kurs ni radionicu. Mini-test je uklonjen (AI ga reši).
- Lista anonimnih mentora sortirana po skoru poklapanja (`skor()`, heuristika), sa razlozima poklapanja.
- Signali (strana Signali): šalje samo učenik, mentor vidi i prihvata samo signale iz potvrđenih oblasti.
- Arhiva signala: mentor pri „Završi mentorstvo“ upiše problem i rešenje (samo šifre); pretraga i filter po oblasti; dok učenik piše signal, server traži sličan rešen (`back/slicnost.py`: koreni reči bez padeža, rečnik srodnih pojmova `POJMOVI`, greške u kucanju, retke reči vrede više; od 50%, bar dve reči i bar jedna ista reč; vraća i „Poklapa se: …“) i nudi „Pogledaj rešenje“ ili „Ipak pošalji“. Pet primera (`PRIMERI_ARHIVE`) se upiše samo u praznu arhivu.
- Mentorstvo: zahtev → obostrano prihvatanje → otključan kontakt; koraci na kartici Zahtev → Prihvaćeno → Čas → Ocena.
- Termini: mentor predlaže 1–3 termina (online/uživo, link ili mesto), učenik bira ili odbija sa porukom; otkazivanje; „Čas je održan“ posle početka (+20 poena); dugme „Dodaj u kalendar“ (Google Calendar).
- Poruke u mentorstvu (osvežavanje na 5 s dok je prozor otvoren) i obaveštenje u zvoncetu.
- Ocena mentora (1–5, pohvale, komentar) posle prvog održanog časa; prosek se vidi od 3 ocene.
- Poeni i nivoi mentora (ocena 5/4/3 ★ = 20/10/5, jednom po učeniku; čas 20 kad ga učenik potvrdi; učenik koji oceni radionicu 10; odobren dokaz po izboru admina, obično 50; brz odgovor 5) i traka do sledećeg nivoa.
- „Prvi koraci“ lista za učenika i mentora (može da se sakrije).
- Javni profil mentora `/mentor?code=`: oblasti, stil, poeni, broj časova, utisci, kursevi, radionice, „Zatraži mentorstvo“.
- Zvonce sa obaveštenjima (kurs, mentorstvo, termin, poruka) koja vode na pravo mesto.

**Grupne radionice**
- Mentor kreira radionicu: naziv, oblast (samo potvrđene), opis, kapacitet do 50, datum i vreme, link ili adresa, uputstvo za pripremu.
- Brojač „14 / 20 mesta popunjeno“ sa trakom, „Popunjeno“ kad je puno.
- Pre prijave se vidi samo dan; posle prijave se otključavaju tačno vreme, link i uputstvo; bedž „Prijavljen si“ i sekcija „Moje radionice“.
- Radionice grupisane po danima, održane u posebnom delu, ocena posle održane.

**Kursevi i vodiči**
- Mentor sa odobrenim dokazom (ili 3 dobre ocene) objavljuje kurs: naziv, oblast, teme, nivo, stil, pisani vodič „Kako se to radi“ (`#` podnaslov, `1.` i `-` liste), prilozi samo `.pdf`/`.pptx` (drag & drop, do 10 MB, najviše 5, server proverava i sadržaj fajla).
- Fajlovi se čuvaju u bazi (tabela `kurs_fajlovi`), jer se Render disk briše pri svakom deployu.
- Učenik: pretraga, filter po oblasti, „Za tebe“ (poklapanje sa anketom), kartice sa poenima i bedžom mentora i oznakama PDF/PPTX/vodič, pregled kursa sa vodičem i dugmadima Pregledaj/Preuzmi, upis.
- Učenici čija se anketa poklapa dobijaju obaveštenje kad se kurs objavi.

**Izgled i ostalo**
- Dizajn: topla pozadina, tirkizni akcenat, „manje kutija“ (meke kartice), tamna tema (prati sistem, menja se u meniju).
- Na telefonu donja traka sa navigacijom; kostur pri učitavanju.
- Početna: devet oblasti vode na `/kursevi?oblast=`, brojke sa `/javno/statistika` (sakrivene ako je server nedostupan ili su sve nula).
- Obaveštenje o kolačićima (samo neophodni), link „Kolačići“ u podnožju.
- SEO: og:image i Twitter kartica na svim javnim stranama, `robots.txt` (bez `/admin`), `sitemap.xml`, canonical linkovi.
- Adrese bez `.html`; stara `/istrazi` preusmerava na `/signali`.

---

## Poznati problemi i nedovršeno

1. **Radionica i kurs ne mogu da se izmene** posle kreiranja (nema PATCH ruta). Kurs može samo da se ukloni ili da mu se dodaju/obrišu prilozi. Demo radionice iz `demo_podaci.py` imaju primer-linkove (`meet.google.com`, `discord.com`) koji ne mogu da se promene.
2. **Na živom sajtu nije ručno probano** dok si prijavljen: upload PDF/PPTX, termini i poruke. Prošli su API test i lokalni browser test; na produkciji je provereno samo da rute i fajlovi odgovaraju.
3. **Render besplatna baza traje 30 dana** od pravljenja, oko 12. 12. 2026, pa ističe oko **11. 1. 2027**. Prilozi kurseva su u istoj bazi i zauzimaju prostor (limit besplatne baze je 1 GB).
4. **E2E test (jsdom) nije u repou.** Postojao je samo kao privremeni fajl van projekta; u repou je samo `back/test_api.py`.
5. Prečice u kodu, svaka označena komentarom `shortcut:` ili `TODO`:
   - `main.py`: brojači mejlova i pauza posle pogrešnih kodova su u memoriji (restart ih briše);
   - `main.py`: sažetak profila je šablon, ne AI (`TODO: AI sažetak`);
   - `signali.js`: poruke se osvežavaju na 5 s umesto websocketa;
   - `main.py`: bez `tzdata` tekst obaveštenja o terminu ide u UTC.
6. **Skor poklapanja** (`skor()`) je jednostavna heuristika: oblast, nivo, stil i potvrda; ne gleda teme ni dostupnost. Predlog „pametnijeg blind matching-a“ korisniku nije imao smisla i nije rađen.
7. Lokalni folder `/home/damjan/hakaton` je bio na staroj grani `dizajn-osvezenje`, a u `git stash` postoji stari stash (`stash@{0}`) koji više ne treba.

---

## Sledeći koraci (redom)

1. **Izabrati i napraviti novu funkciju zasnovanu na šiframa.** Predložene, korisnik još nije izabrao:
   - **Pitanja bez stida** (preporuka): javna pitanja i odgovori pod šiframa, „Imam isti problem (n)“, najbolji odgovor daje poene mentoru, iz odgovora jednim klikom „Zatraži mentorstvo“.
   - **Dodaj mentora po šifri**: učenik ukuca `M-845P` ili skenira QR i šalje zahtev baš tom mentoru (malo, dobro uz prethodnu).
   - **Potvrda volontiranja** `/potvrda/M-XXXX`: proverljiv broj časova i radionica za CV, sa QR-om i PDF-om; ime samo ako ga mentor uključi.
   - **Drug za učenje**: anonimno spajanje dva učenika sa istim temama i nivoom.
2. **Probati ceo tok na živom sajtu** sa dva naloga: anketa → zahtev → prihvatanje → termini → poruke → održan čas → ocena; kurs sa PDF/PPTX prilogom; prijava na radionicu.
3. **Pre prezentacije** pokrenuti `back/demo_podaci.py` na produkciji sa pravim mentorskim nalogom.
4. **Dodati izmenu radionice i kursa** (PATCH rute + dugme „Izmeni“), bar link i uputstvo radionice.
5. **Rešiti bazu pre ~11. 1. 2027**: preći na plaćeni plan ili napraviti novu bazu i prebaciti podatke.
6. Po želji: vratiti e2e test u repo (traži `jsdom`, tj. npm samo za test), pametniji skor (teme, dostupnost, opterećenje mentora).
