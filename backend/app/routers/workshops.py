from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DB, CurrentUser, OptionalUser, category_by_slug
from ..models import Level, SkillRole, Workshop, WorkshopParticipant, WorkshopStatus
from ..schemas import WorkshopIn, WorkshopOut
from ..views import workshop_out

router = APIRouter(prefix="/api/workshops", tags=["workshops"])


@router.get("", response_model=list[WorkshopOut])
def list_workshops(db: DB, me: OptionalUser, category: str | None = None, level: Level | None = None):
    q = select(Workshop).where(Workshop.status.in_([WorkshopStatus.open, WorkshopStatus.full]))
    if category:
        q = q.where(Workshop.category_id == category_by_slug(db, category).id)
    if level:
        q = q.where(Workshop.level == level)
    return [workshop_out(w, me) for w in db.scalars(q.order_by(Workshop.scheduled_at))]


@router.post("", response_model=WorkshopOut, status_code=status.HTTP_201_CREATED)
def create_workshop(data: WorkshopIn, me: CurrentUser, db: DB):
    cat = category_by_slug(db, data.category)
    if not any(s.role == SkillRole.teach and s.category_id == cat.id for s in me.skills):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Radionicu može da vodi samo mentor te oblasti")
    if data.max_participants < data.min_participants:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "max_participants < min_participants")
    w = Workshop(mentor_id=me.id, category_id=cat.id, **data.model_dump(exclude={"category"}))
    db.add(w)
    db.commit()
    db.refresh(w)
    return workshop_out(w, me)


@router.post("/{workshop_id}/join", response_model=WorkshopOut)
def join(workshop_id: int, me: CurrentUser, db: DB):
    w = db.get(Workshop, workshop_id)
    if not w:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Radionica nije pronađena")
    if w.mentor_id == me.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Ti vodiš ovu radionicu")
    if any(p.student_id == me.id for p in w.participants):
        return workshop_out(w, me)
    if w.status != WorkshopStatus.open or len(w.participants) >= w.max_participants:
        raise HTTPException(status.HTTP_409_CONFLICT, "Radionica je popunjena ili zatvorena")
    w.participants.append(WorkshopParticipant(student_id=me.id))
    if len(w.participants) >= w.max_participants:
        w.status = WorkshopStatus.full
    db.commit()
    return workshop_out(w, me)


@router.post("/{workshop_id}/leave", response_model=WorkshopOut)
def leave(workshop_id: int, me: CurrentUser, db: DB):
    w = db.get(Workshop, workshop_id)
    if not w:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Radionica nije pronađena")
    p = next((p for p in w.participants if p.student_id == me.id), None)
    if p:
        w.participants.remove(p)
        if w.status == WorkshopStatus.full:
            w.status = WorkshopStatus.open
        db.commit()
    return workshop_out(w, me)
