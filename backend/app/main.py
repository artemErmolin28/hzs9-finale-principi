from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import models  # noqa: F401  (registruje tabele)
from .config import settings
from .db import Base, SessionLocal, engine
from .routers import auth, categories, me, mentors, mentorships, signals, workshops
from .seed import seed_categories


@asynccontextmanager
async def lifespan(_: FastAPI):
    # za hakaton: tabele se prave na startu (bez migracija)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed_categories(db)
    yield


app = FastAPI(title="Mentorstvo 2.0 API", lifespan=lifespan)

# front može da se otvori i direktno (file:// ili drugi port)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

for r in (auth, categories, me, mentors, signals, mentorships, workshops):
    app.include_router(r.router)


@app.get("/api/health", tags=["meta"])
def health():
    return {"status": "ok"}


front = Path(settings.front_dir)
if not front.is_absolute():
    front = Path(__file__).resolve().parent.parent / front
if front.is_dir():
    app.mount("/", StaticFiles(directory=front, html=True), name="front")
