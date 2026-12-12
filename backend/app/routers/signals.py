from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DB, CurrentUser, category_by_slug
from ..matching import score
from ..models import Mentorship, Mode, Signal, SignalStatus, SkillRole, now
from ..schemas import MentorshipOut, SignalIn, SignalOut
from ..views import mentorship_out, signal_out

router = APIRouter(prefix="/api/signals", tags=["signals"])


@router.post("", response_model=SignalOut, status_code=status.HTTP_201_CREATED)
def create_signal(data: SignalIn, me: CurrentUser, db: DB):
    cat = category_by_slug(db, data.category)
    s = Signal(student_id=me.id, category_id=cat.id, title=data.title, description=data.description, level=data.level)
    db.add(s)
    db.commit()
    db.refresh(s)
    return signal_out(s)


@router.get("/mine", response_model=list[SignalOut])
def my_signals(me: CurrentUser, db: DB):
    q = select(Signal).where(Signal.student_id == me.id).order_by(Signal.created_at.desc())
    return [signal_out(s) for s in db.scalars(q)]


@router.get("/board", response_model=list[SignalOut])
def board(me: CurrentUser, db: DB):
    """Tabla mentora: otvoreni signali u oblastima koje korisnik predaje."""
    teach_ids = [s.category_id for s in me.skills if s.role == SkillRole.teach]
    if not teach_ids:
        return []
    q = (
        select(Signal)
        .where(Signal.status == SignalStatus.open, Signal.category_id.in_(teach_ids), Signal.student_id != me.id)
        .order_by(Signal.created_at.desc())
    )
    return [signal_out(s) for s in db.scalars(q)]


@router.post("/{signal_id}/cancel", response_model=SignalOut)
def cancel_signal(signal_id: int, me: CurrentUser, db: DB):
    s = db.get(Signal, signal_id)
    if not s or s.student_id != me.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Signal nije pronađen")
    if s.status != SignalStatus.open:
        raise HTTPException(status.HTTP_409_CONFLICT, "Signal više nije otvoren")
    s.status = SignalStatus.cancelled
    db.commit()
    return signal_out(s)


@router.post("/{signal_id}/accept", response_model=MentorshipOut, status_code=status.HTTP_201_CREATED)
def accept_signal(signal_id: int, me: CurrentUser, db: DB):
    """Mentor prihvata signal → nastaje mentorstvo koje čeka potvrdu učenika."""
    s = db.get(Signal, signal_id)
    if not s:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Signal nije pronađen")
    if s.status != SignalStatus.open:
        raise HTTPException(status.HTTP_409_CONFLICT, "Signal je već preuzet ili zatvoren")
    if s.student_id == me.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Ne možeš prihvatiti svoj signal")
    if not any(sk.role == SkillRole.teach and sk.category_id == s.category_id for sk in me.skills):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Ne predaješ ovu oblast")

    m = Mentorship(
        student_id=s.student_id,
        mentor_id=me.id,
        category_id=s.category_id,
        signal_id=s.id,
        initiated_by=Mode.mentor,
        match_score=score(s.student, me, s.category_id),
        mentor_accepted_at=now(),
    )
    s.status = SignalStatus.taken
    db.add(m)
    db.commit()
    db.refresh(m)
    return mentorship_out(m, me)
