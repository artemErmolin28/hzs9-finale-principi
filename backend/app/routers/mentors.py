from fastapi import APIRouter
from sqlalchemy import select

from ..deps import DB, OptionalUser, category_by_slug
from ..matching import score
from ..models import Level, LearningStyle, SkillRole, User, UserSkill, VerificationStatus, VibeProfile
from ..schemas import MentorCardOut
from ..views import anon_user

router = APIRouter(prefix="/api/mentors", tags=["mentors"])


@router.get("", response_model=list[MentorCardOut])
def list_mentors(
    db: DB,
    me: OptionalUser,
    category: str | None = None,
    level: Level | None = None,
    style: LearningStyle | None = None,
    verified_only: bool = False,
):
    """Anonimni mentori (stranica Istraži). Ako je korisnik prijavljen i izabrana je oblast, sortira po skoru."""
    q = select(User).join(UserSkill).where(UserSkill.role == SkillRole.teach).distinct()
    cat = category_by_slug(db, category) if category else None
    if cat:
        q = q.where(UserSkill.category_id == cat.id)
    if level:
        q = q.where(UserSkill.level == level)
    if verified_only:
        q = q.where(UserSkill.verification_status == VerificationStatus.verified)
    if style:
        q = q.join(VibeProfile).where(VibeProfile.learning_style == style)
    if me:
        q = q.where(User.id != me.id)

    cards = []
    for u in db.scalars(q).all():
        card = MentorCardOut(**anon_user(u).model_dump())
        if me and cat:
            card.match_score = score(me, u, cat.id)
        cards.append(card)
    cards.sort(key=lambda c: c.match_score or 0, reverse=True)
    return cards
