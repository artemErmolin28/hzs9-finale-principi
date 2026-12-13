import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase

load_dotenv()

URL = os.getenv("DATABASE_URL")
if not URL:
    raise RuntimeError("DATABASE_URL nije postavljen (proveri .env fajl)")

for staro in ("postgres://", "postgresql://"):
    if URL.startswith(staro):
        URL = "postgresql+psycopg://" + URL[len(staro):]
        break

# Baza radi u UTC-u, pa su sva vremena ista bez obzira na server;
# API ih vraća sa oznakom +00:00, a browser ih sam prevodi u lokalno vreme.
# SQLite (npr. DATABASE_URL=sqlite:///lokalno.db) služi samo za brzo lokalno probanje, bez PostgreSQL-a.
# Bazen (20+30) mora biti veći od 40 niti u kojima FastAPI pokreće rute, inače se pod opterećenjem
# zaglavi: sve niti čekaju konekciju, a zatvaranje sesije (vraća konekciju) čeka slobodnu nit.
engine = create_engine(URL, pool_pre_ping=True,
                       **({} if URL.startswith("sqlite") else {"pool_size": 20, "max_overflow": 30, "connect_args": {"options": "-c timezone=UTC"}}))
SessionLocal = sessionmaker(bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
