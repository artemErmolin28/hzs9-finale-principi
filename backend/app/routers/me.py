from fastapi import APIRouter, HTTPException, status

from ..deps import DB, CurrentUser, category_by_slug
from ..models import SkillRole, UserSkill, VerificationStatus, VibeProfile
from ..schemas import MeOut, MeUpdate, ModeIn, SurveyIn, VerificationIn

router = APIRouter(prefix="/api/me", tags=["me"])


def _summary(survey: SurveyIn) -> str:
    # TODO: AI sažetak; za sada šablon
    learn = [s.category for s in survey.skills if s.role == SkillRole.learn]
    teach = [s.category for s in survey.skills if s.role == SkillRole.teach]
    parts = []
    if learn:
        parts.append("Uči: " + ", ".join(learn))
    if teach:
        parts.append("Predaje: " + ", ".join(teach))
    v = survey.vibe
    parts.append(f"Stil: {v.learning_style.value}, tempo: {v.pace.value}, energija: {v.energy.value}")
    return ". ".join(parts) + "."


@router.get("", response_model=MeOut)
def get_me(me: CurrentUser):
    return me


@router.patch("", response_model=MeOut)
def update_me(data: MeUpdate, me: CurrentUser, db: DB):
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(me, field, value)
    db.commit()
    return me


@router.put("/mode", response_model=MeOut)
def set_mode(data: ModeIn, me: CurrentUser, db: DB):
    me.active_mode = data.mode
    db.commit()
    return me


@router.put("/survey", response_model=MeOut)
def submit_survey(data: SurveyIn, me: CurrentUser, db: DB):
    """Anketa zamenjuje veštine i vibe profil. Verifikacija postojećih teach veština se čuva."""
    kept_verification = {
        (s.category_id, s.role): (s.verification_status, s.verification_note) for s in me.skills
    }
    me.skills.clear()
    db.flush()
    for s in data.skills:
        cat = category_by_slug(db, s.category)
        status_, note = kept_verification.get((cat.id, s.role), (VerificationStatus.none, None))
        me.skills.append(
            UserSkill(
                category_id=cat.id,
                role=s.role,
                level=s.level,
                topics=s.topics,
                verification_status=status_,
                verification_note=note,
            )
        )
    v = data.vibe
    if me.vibe is None:
        me.vibe = VibeProfile(learning_style=v.learning_style)
    me.vibe.learning_style = v.learning_style
    me.vibe.pace = v.pace
    me.vibe.energy = v.energy
    me.vibe.goals = v.goals
    me.vibe.summary = _summary(data)
    db.commit()
    db.refresh(me)
    return me


@router.post("/verification", response_model=MeOut)
def request_verification(data: VerificationIn, me: CurrentUser, db: DB):
    cat = category_by_slug(db, data.category)
    skill = next((s for s in me.skills if s.category_id == cat.id and s.role == SkillRole.teach), None)
    if not skill:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Prvo dodaj ovu oblast kao 'teach' u anketi")
    skill.verification_status = VerificationStatus.pending
    skill.verification_note = data.note
    db.commit()
    return me
