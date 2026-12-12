"""Ceo tok: anketa → mentori → signal → obostrano prihvatanje → kontakt → radionica."""

import os
from datetime import datetime, timedelta, timezone

os.environ["DATABASE_URL"] = "sqlite:///./test.db"

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client():
    if os.path.exists("test.db"):
        os.remove("test.db")
    from app.main import app

    with TestClient(app) as c:
        yield c
    os.remove("test.db")


def register(c, email, name):
    r = c.post("/api/auth/register", json={"email": email, "password": "lozinka123", "full_name": name, "city": "Čačak"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_full_flow(client):
    c = client
    assert len(c.get("/api/categories").json()) == 8

    mentor = register(c, "mentor@test.rs", "Ana Mentor")
    student = register(c, "ucenik@test.rs", "Marko Učenik")

    r = c.put("/api/me/survey", headers=mentor, json={
        "skills": [{"category": "programiranje", "role": "teach", "level": "advanced", "topics": "Python"}],
        "vibe": {"learning_style": "practical", "pace": "fast"},
    })
    assert r.status_code == 200, r.text
    r = c.put("/api/me/survey", headers=student, json={
        "skills": [{"category": "programiranje", "role": "learn", "level": "beginner"}],
        "vibe": {"learning_style": "practical", "pace": "fast"},
    })
    assert r.json()["vibe"]["summary"]

    # anonimni mentori — bez imena i emaila
    cards = c.get("/api/mentors?category=programiranje", headers=student).json()
    assert len(cards) == 1 and "full_name" not in cards[0] and "email" not in cards[0]
    assert cards[0]["match_score"] > 0.8

    # signal → tabla mentora → prihvatanje
    sig = c.post("/api/signals", headers=student, json={"category": "programiranje", "title": "Zapeo sam sa rekurzijom", "level": "beginner"}).json()
    board = c.get("/api/signals/board", headers=mentor).json()
    assert [s["id"] for s in board] == [sig["id"]]
    m = c.post(f"/api/signals/{sig['id']}/accept", headers=mentor).json()
    assert m["mentor_accepted"] and not m["unlocked"] and m["other_contact"] is None

    # učenik vidi samo šifru dok ne prihvati
    m_student = c.get(f"/api/mentorships/{m['id']}", headers=student).json()
    assert m_student["other_contact"] is None
    m_student = c.post(f"/api/mentorships/{m['id']}/accept", headers=student).json()
    assert m_student["unlocked"] and m_student["other_contact"]["full_name"] == "Ana Mentor"

    # termin
    when = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    s = c.post(f"/api/mentorships/{m['id']}/sessions", headers=student, json={"scheduled_at": when})
    assert s.status_code == 201

    # radionica
    w = c.post("/api/workshops", headers=mentor, json={
        "category": "programiranje", "title": "Uvod u Python", "level": "beginner",
        "scheduled_at": when, "meeting_url": "https://meet.example/abc",
    }).json()
    assert w["meeting_url"]
    public = c.get("/api/workshops").json()
    assert public[0]["meeting_url"] is None
    joined = c.post(f"/api/workshops/{w['id']}/join", headers=student).json()
    assert joined["joined"] and joined["participants_count"] == 1 and joined["meeting_url"]

    # učenik ne može da pravi radionicu
    assert c.post("/api/workshops", headers=student, json={
        "category": "programiranje", "title": "Moja radionica", "level": "beginner", "scheduled_at": when,
    }).status_code == 403
