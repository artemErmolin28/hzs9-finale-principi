# Backend — Mentorstvo 2.0

FastAPI + SQLAlchemy 2. Lokalno radi na SQLite, a za Postgres je dovoljno promeniti `DATABASE_URL`.
Šema baze sa ER dijagramom je u [`docs/schema.md`](../docs/schema.md).

## Pokretanje

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env
.venv/bin/uvicorn app.main:app --reload
```

- Front (`../front`): http://localhost:8000/
- Swagger: http://localhost:8000/docs

Tabele i osam oblasti se prave automatski pri startu.

## Testovi

```bash
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q
```

## API ukratko

Auth je `Authorization: Bearer <token>`, token se dobija iz `/api/auth/register` ili `/api/auth/login`.

| Metod | Putanja | Šta radi |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | nalog i token |
| GET | `/api/categories` | 8 oblasti talenata |
| GET / PATCH | `/api/me` | moj profil (uključuje lične podatke) |
| PUT | `/api/me/mode` | prekidač Učenik / Mentor |
| PUT | `/api/me/survey` | anketa: veštine (learn/teach, nivo) i vibe |
| POST | `/api/me/verification` | zahtev za verifikaciju znanja mentora |
| GET | `/api/mentors?category=&level=&style=&verified_only=` | anonimni mentori sa `match_score` |
| POST | `/api/signals` | učenik šalje signal |
| GET | `/api/signals/mine`, `/api/signals/board` | moji signali / tabla mentora |
| POST | `/api/signals/{id}/accept`, `/cancel` | mentor prihvata / učenik otkazuje |
| GET / POST | `/api/mentorships` | lista / zahtev mentoru po `mentor_code` |
| POST | `/api/mentorships/{id}/accept`, `/decline`, `/end` | obostrano prihvatanje otključava kontakt |
| POST | `/api/mentorships/{id}/sessions`, `.../sessions/{sid}/confirm` | dogovor termina |
| GET / POST | `/api/workshops` | radionice (4–6 učenika) |
| POST | `/api/workshops/{id}/join`, `/leave` | prijava / odjava |

## Šta je privremeno

- Tabele se prave preko `create_all` (bez Alembic migracija), što je dovoljno za hakaton.
- `app/matching.py` je heuristika umesto AI. `summary` u vibe profilu je šablon.
- Verifikaciju mentora (`pending` → `verified`) za sada nema ko da odobri, pa admin endpoint tek treba dodati.
