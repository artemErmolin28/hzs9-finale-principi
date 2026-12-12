"""Pydantic šeme za API. Javne (anonimne) šeme nikad ne sadrže lične podatke."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from .models import (
    Energy,
    LearningStyle,
    Level,
    MentorshipStatus,
    Mode,
    Pace,
    SessionStatus,
    SignalStatus,
    SkillRole,
    VerificationStatus,
    WorkshopStatus,
)


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- auth ---

class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: str = Field(min_length=1, max_length=120)
    city: str | None = None
    school: str | None = None
    contact: str | None = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


# --- kategorije ---

class CategoryOut(ORM):
    id: int
    slug: str
    name: str
    subtitle: str
    icon: str


# --- profil ---

class SkillIn(BaseModel):
    category: str = Field(description="slug kategorije, npr. 'programiranje'")
    role: SkillRole
    level: Level
    topics: str = ""


class SkillOut(ORM):
    category: CategoryOut
    role: SkillRole
    level: Level
    topics: str
    verification_status: VerificationStatus


class VibeIn(BaseModel):
    learning_style: LearningStyle
    pace: Pace = Pace.steady
    energy: Energy = Energy.balanced
    goals: str = ""


class VibeOut(ORM):
    learning_style: LearningStyle
    pace: Pace
    energy: Energy
    goals: str
    summary: str


class SurveyIn(BaseModel):
    """Anketa: tri pitanja — oblasti, nivo, stil."""

    skills: list[SkillIn] = Field(min_length=1)
    vibe: VibeIn


class ContactOut(ORM):
    full_name: str
    email: EmailStr
    city: str | None
    school: str | None
    contact: str | None


class MeOut(ContactOut):
    id: int
    anon_code: str
    active_mode: Mode
    skills: list[SkillOut]
    vibe: VibeOut | None


class MeUpdate(BaseModel):
    full_name: str | None = None
    city: str | None = None
    school: str | None = None
    contact: str | None = None


class ModeIn(BaseModel):
    mode: Mode


class VerificationIn(BaseModel):
    category: str
    note: str = Field(min_length=1, max_length=500, description="link na portfolio, takmičenje, sertifikat...")


# --- anonimni prikaz ---

class AnonUserOut(ORM):
    anon_code: str
    skills: list[SkillOut]
    vibe: VibeOut | None


class MentorCardOut(AnonUserOut):
    match_score: float | None = None


# --- signali ---

class SignalIn(BaseModel):
    category: str
    title: str = Field(min_length=3, max_length=160)
    description: str = ""
    level: Level


class SignalOut(ORM):
    id: int
    category: CategoryOut
    title: str
    description: str
    level: Level
    status: SignalStatus
    created_at: datetime
    student_code: str


# --- mentorstva ---

class MentorshipRequestIn(BaseModel):
    mentor_code: str
    category: str


class SessionIn(BaseModel):
    scheduled_at: datetime
    duration_min: int = Field(60, ge=15, le=240)
    note: str = ""


class SessionOut(ORM):
    id: int
    scheduled_at: datetime
    duration_min: int
    status: SessionStatus
    note: str


class MentorshipOut(BaseModel):
    id: int
    category: CategoryOut
    status: MentorshipStatus
    initiated_by: Mode
    my_role: Mode
    match_score: float | None
    student_accepted: bool
    mentor_accepted: bool
    unlocked: bool
    other_code: str
    # popunjeno samo kad je mentorstvo otključano
    other_contact: ContactOut | None = None
    signal_id: int | None
    sessions: list[SessionOut] = []
    created_at: datetime


# --- radionice ---

class WorkshopIn(BaseModel):
    category: str
    title: str = Field(min_length=3, max_length=160)
    description: str = ""
    level: Level
    scheduled_at: datetime
    duration_min: int = Field(90, ge=30, le=300)
    min_participants: int = Field(4, ge=1)
    max_participants: int = Field(6, le=12)
    meeting_url: str | None = None


class WorkshopOut(BaseModel):
    id: int
    category: CategoryOut
    title: str
    description: str
    level: Level
    scheduled_at: datetime
    duration_min: int
    min_participants: int
    max_participants: int
    participants_count: int
    status: WorkshopStatus
    mentor_code: str
    joined: bool = False
    # link se vidi samo mentoru i prijavljenim učesnicima
    meeting_url: str | None = None
