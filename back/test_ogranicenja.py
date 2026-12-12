# Baza sama odbija besmislene redove, i kad se zaobiđe API. Pokretanje: python test_ogranicenja.py
import os, sys, tempfile
db_path = tempfile.mktemp(suffix=".db")
os.environ["DATABASE_URL"] = "sqlite:///" + db_path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import main, models
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
s = main.SessionLocal()
s.execute(text("PRAGMA foreign_keys=ON"))
def u(email):
    x = models.User(email=email, password_hash="x", ime=email, anon_code="K-" + email[:4].upper(), verifikovan=True); s.add(x); s.commit(); return x
a, b = u("ana@x"), u("bojan@x")
it = s.query(models.Oblast).filter_by(slug="it").one()
def odbijeno(opis, obj):
    s.add(obj)
    try:
        s.commit(); print("GREŠKA — baza je primila:", opis); ok = False
    except IntegrityError as e:
        s.rollback(); print("OK odbijeno:", opis, "→", str(e.orig).split("\n")[0][:70]); ok = True
    return ok
def primljeno(opis, obj):
    s.add(obj); s.commit(); print("OK primljeno:", opis)
M = lambda **k: models.Mentorstvo(**{"ucenik_id": a.id, "mentor_id": b.id, "oblast_id": it.id, "pokrenuo": "ucenik", **k})
rez = [
    odbijeno("mentor sam sebi", M(mentor_id=a.id)),
    odbijeno("nepoznat status mentorstva", M(status="nesto")),
    odbijeno("otključano bez obostranog prihvatanja", M(otkljucano_at=main.sad())),
]
primljeno("prvo otvoreno mentorstvo Ana→Bojan (IT)", M())
rez.append(odbijeno("drugo otvoreno mentorstvo isti par i oblast", M()))
primljeno("obrnuto: Bojan uči od Ane (graf, ne krug)", M(ucenik_id=b.id, mentor_id=a.id))
s.query(models.Mentorstvo).filter_by(ucenik_id=a.id).update({"status": "zavrseno"}); s.commit()
primljeno("novo mentorstvo istog para posle završenog", M())
rez += [
    odbijeno("prijateljstvo sa samim sobom", models.Prijateljstvo(od_id=a.id, za_id=a.id)),
]
primljeno("prijateljstvo Ana→Bojan", models.Prijateljstvo(od_id=a.id, za_id=b.id))
rez += [
    odbijeno("isto prijateljstvo u obrnutom smeru", models.Prijateljstvo(od_id=b.id, za_id=a.id)),
    odbijeno("ocena i za mentorstvo i bez ičega", models.Ocena(ucenik_id=a.id, mentor_id=b.id, zvezdice=5)),
    odbijeno("ocena samom sebi", models.Ocena(ucenik_id=a.id, mentor_id=a.id, mentorstvo_id=1, zvezdice=5)),
    odbijeno("potvrđena veština koju ne predaje", models.Vestina(user_id=a.id, oblast_id=it.id, uloga="zna", nivo="srednji", verifikacija="potvrdjena")),
    odbijeno("nepoznat nivo signala", models.Signal(user_id=a.id, oblast_id=it.id, naslov="x", nivo="ekspert")),
]
print("SVA OGRANIČENJA RADE" if all(rez) else "NEKA OGRANIČENJA NE RADE")
os.remove(db_path)
