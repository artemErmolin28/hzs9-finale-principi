"""Pretvaranje modela u API odgovore (čuva anonimnost)."""

from .models import Mentorship, Mode, Signal, User, Workshop
from .schemas import (
    AnonUserOut,
    CategoryOut,
    ContactOut,
    MentorshipOut,
    SessionOut,
    SignalOut,
    WorkshopOut,
)


def anon_user(u: User) -> AnonUserOut:
    return AnonUserOut.model_validate(u)


def signal_out(s: Signal) -> SignalOut:
    return SignalOut(
        id=s.id,
        category=CategoryOut.model_validate(s.category),
        title=s.title,
        description=s.description,
        level=s.level,
        status=s.status,
        created_at=s.created_at,
        student_code=s.student.anon_code,
    )


def mentorship_out(m: Mentorship, me: User) -> MentorshipOut:
    i_am_student = m.student_id == me.id
    other = m.mentor if i_am_student else m.student
    unlocked = m.unlocked_at is not None
    return MentorshipOut(
        id=m.id,
        category=CategoryOut.model_validate(m.category),
        status=m.status,
        initiated_by=m.initiated_by,
        my_role=Mode.student if i_am_student else Mode.mentor,
        match_score=m.match_score,
        student_accepted=m.student_accepted_at is not None,
        mentor_accepted=m.mentor_accepted_at is not None,
        unlocked=unlocked,
        other_code=other.anon_code,
        other_contact=ContactOut.model_validate(other) if unlocked else None,
        signal_id=m.signal_id,
        sessions=[SessionOut.model_validate(s) for s in m.sessions] if unlocked else [],
        created_at=m.created_at,
    )


def workshop_out(w: Workshop, me: User | None) -> WorkshopOut:
    joined = me is not None and any(p.student_id == me.id for p in w.participants)
    can_see_link = joined or (me is not None and w.mentor_id == me.id)
    return WorkshopOut(
        id=w.id,
        category=CategoryOut.model_validate(w.category),
        title=w.title,
        description=w.description,
        level=w.level,
        scheduled_at=w.scheduled_at,
        duration_min=w.duration_min,
        min_participants=w.min_participants,
        max_participants=w.max_participants,
        participants_count=len(w.participants),
        status=w.status,
        mentor_code=w.mentor.anon_code,
        joined=joined,
        meeting_url=w.meeting_url if can_see_link else None,
    )
