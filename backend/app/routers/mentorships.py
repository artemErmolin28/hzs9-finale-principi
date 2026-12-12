from fastapi import APIRouter, HTTPException, status
from sqlalchemy import or_, select

from ..deps import DB, CurrentUser, category_by_slug
from ..matching import score
from ..models import (
    Mentorship,
    MentorshipSession,
    MentorshipStatus,
    Mode,
    SessionStatus,
    Signal,
    SignalStatus,
    SkillRole,
    User,
    now,
)
from ..schemas import MentorshipOut, MentorshipRequestIn, SessionIn, SessionOut
from ..views import mentorship_out

router = APIRouter(prefix="/api/mentorships", tags=["mentorships"])


def _get_own(db, mentorship_id: int, me: User) -> Mentorship:
    m = db.get(Mentorship, mentorship_id)
    if not m or me.id not in (m.student_id, m.mentor_id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mentorstvo nije pronađeno")
    return m


@router.get("", response_model=list[MentorshipOut])
def list_mentorships(me: CurrentUser, db: DB):
    q = (
        select(Mentorship)
        .where(or_(Mentorship.student_id == me.id, Mentorship.mentor_id == me.id))
        .order_by(Mentorship.created_at.desc())
    )
    return [mentorship_out(m, me) for m in db.scalars(q)]


@router.post("", response_model=MentorshipOut, status_code=status.HTTP_201_CREATED)
def request_mentorship(data: MentorshipRequestIn, me: CurrentUser, db: DB):
    """Učenik traži mentorstvo od anonimnog mentora (po šifri)."""
    mentor = db.scalar(select(User).where(User.anon_code == data.mentor_code))
    if not mentor or mentor.id == me.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mentor nije pronađen")
    cat = category_by_slug(db, data.category)
    if not any(s.role == SkillRole.teach and s.category_id == cat.id for s in mentor.skills):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Mentor ne predaje ovu oblast")
    dup = db.scalar(
        select(Mentorship.id).where(
            Mentorship.student_id == me.id,
            Mentorship.mentor_id == mentor.id,
            Mentorship.category_id == cat.id,
            Mentorship.status.in_([MentorshipStatus.pending, MentorshipStatus.active]),
        )
    )
    if dup:
        raise HTTPException(status.HTTP_409_CONFLICT, "Zahtev već postoji")

    m = Mentorship(
        student_id=me.id,
        mentor_id=mentor.id,
        category_id=cat.id,
        initiated_by=Mode.student,
        match_score=score(me, mentor, cat.id),
        student_accepted_at=now(),
    )
    db.add(m)
    db.commit()
    db.refresh(m)
    return mentorship_out(m, me)


@router.get("/{mentorship_id}", response_model=MentorshipOut)
def get_mentorship(mentorship_id: int, me: CurrentUser, db: DB):
    return mentorship_out(_get_own(db, mentorship_id, me), me)


@router.post("/{mentorship_id}/accept", response_model=MentorshipOut)
def accept(mentorship_id: int, me: CurrentUser, db: DB):
    m = _get_own(db, mentorship_id, me)
    if m.status != MentorshipStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "Mentorstvo nije na čekanju")
    if me.id == m.student_id:
        m.student_accepted_at = m.student_accepted_at or now()
    else:
        m.mentor_accepted_at = m.mentor_accepted_at or now()
    if m.student_accepted_at and m.mentor_accepted_at:
        m.status = MentorshipStatus.active
        m.unlocked_at = now()  # obostrano prihvaćeno → identitet se otkriva
    db.commit()
    return mentorship_out(m, me)


@router.post("/{mentorship_id}/decline", response_model=MentorshipOut)
def decline(mentorship_id: int, me: CurrentUser, db: DB):
    m = _get_own(db, mentorship_id, me)
    if m.status != MentorshipStatus.pending:
        raise HTTPException(status.HTTP_409_CONFLICT, "Mentorstvo nije na čekanju")
    m.status = MentorshipStatus.declined
    # odbijen signal se vraća na tablu
    if m.signal_id:
        sig = db.get(Signal, m.signal_id)
        if sig and sig.status == SignalStatus.taken:
            sig.status = SignalStatus.open
    db.commit()
    return mentorship_out(m, me)


@router.post("/{mentorship_id}/end", response_model=MentorshipOut)
def end(mentorship_id: int, me: CurrentUser, db: DB):
    m = _get_own(db, mentorship_id, me)
    if m.status != MentorshipStatus.active:
        raise HTTPException(status.HTTP_409_CONFLICT, "Mentorstvo nije aktivno")
    m.status = MentorshipStatus.ended
    db.commit()
    return mentorship_out(m, me)


@router.post("/{mentorship_id}/sessions", response_model=SessionOut, status_code=status.HTTP_201_CREATED)
def propose_session(mentorship_id: int, data: SessionIn, me: CurrentUser, db: DB):
    m = _get_own(db, mentorship_id, me)
    if m.status != MentorshipStatus.active:
        raise HTTPException(status.HTTP_409_CONFLICT, "Termin se dogovara tek posle otključavanja")
    s = MentorshipSession(mentorship_id=m.id, **data.model_dump())
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


@router.post("/{mentorship_id}/sessions/{session_id}/confirm", response_model=SessionOut)
def confirm_session(mentorship_id: int, session_id: int, me: CurrentUser, db: DB):
    m = _get_own(db, mentorship_id, me)
    s = db.get(MentorshipSession, session_id)
    if not s or s.mentorship_id != m.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Termin nije pronađen")
    s.status = SessionStatus.confirmed
    db.commit()
    return s
