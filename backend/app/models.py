"""SQLAlchemy modeli. Opis šeme: docs/schema.md."""

import enum
from datetime import datetime, timezone

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def now() -> datetime:
    return datetime.now(timezone.utc)


def _enum(e: type[enum.Enum]) -> Enum:
    # čuvamo vrednosti ("student"), ne imena članova
    return Enum(e, values_callable=lambda x: [m.value for m in x], native_enum=False, length=20)


class Mode(str, enum.Enum):
    student = "student"
    mentor = "mentor"


class SkillRole(str, enum.Enum):
    learn = "learn"
    teach = "teach"


class Level(str, enum.Enum):
    beginner = "beginner"
    intermediate = "intermediate"
    advanced = "advanced"


class VerificationStatus(str, enum.Enum):
    none = "none"
    pending = "pending"
    verified = "verified"
    rejected = "rejected"


class LearningStyle(str, enum.Enum):
    visual = "visual"
    practical = "practical"
    theoretical = "theoretical"
    conversational = "conversational"


class Pace(str, enum.Enum):
    slow = "slow"
    steady = "steady"
    fast = "fast"


class Energy(str, enum.Enum):
    calm = "calm"
    balanced = "balanced"
    energetic = "energetic"


class SignalStatus(str, enum.Enum):
    open = "open"
    taken = "taken"
    closed = "closed"
    cancelled = "cancelled"


class MentorshipStatus(str, enum.Enum):
    pending = "pending"
    active = "active"
    declined = "declined"
    ended = "ended"


class SessionStatus(str, enum.Enum):
    proposed = "proposed"
    confirmed = "confirmed"
    done = "done"
    cancelled = "cancelled"


class WorkshopStatus(str, enum.Enum):
    open = "open"
    full = "full"
    done = "done"
    cancelled = "cancelled"


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    # lični podaci — vidljivi drugoj strani tek posle otključavanja
    full_name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str | None] = mapped_column(String(80))
    school: Mapped[str | None] = mapped_column(String(160))
    contact: Mapped[str | None] = mapped_column(String(160))
    # javni identitet
    anon_code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    active_mode: Mapped[Mode] = mapped_column(_enum(Mode), default=Mode.student)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    skills: Mapped[list["UserSkill"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    vibe: Mapped["VibeProfile | None"] = relationship(back_populates="user", cascade="all, delete-orphan")


class Category(Base):
    __tablename__ = "categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    slug: Mapped[str] = mapped_column(String(40), unique=True)
    name: Mapped[str] = mapped_column(String(80))
    subtitle: Mapped[str] = mapped_column(String(160), default="")
    icon: Mapped[str] = mapped_column(String(40), default="")


class UserSkill(Base):
    __tablename__ = "user_skills"
    __table_args__ = (UniqueConstraint("user_id", "category_id", "role"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    role: Mapped[SkillRole] = mapped_column(_enum(SkillRole))
    level: Mapped[Level] = mapped_column(_enum(Level))
    topics: Mapped[str] = mapped_column(String(255), default="")
    verification_status: Mapped[VerificationStatus] = mapped_column(
        _enum(VerificationStatus), default=VerificationStatus.none
    )
    verification_note: Mapped[str | None] = mapped_column(String(500))

    user: Mapped[User] = relationship(back_populates="skills")
    category: Mapped[Category] = relationship()


class VibeProfile(Base):
    __tablename__ = "vibe_profiles"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    learning_style: Mapped[LearningStyle] = mapped_column(_enum(LearningStyle))
    pace: Mapped[Pace] = mapped_column(_enum(Pace), default=Pace.steady)
    energy: Mapped[Energy] = mapped_column(_enum(Energy), default=Energy.balanced)
    goals: Mapped[str] = mapped_column(String(500), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    user: Mapped[User] = relationship(back_populates="vibe")


class Signal(Base):
    __tablename__ = "signals"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    level: Mapped[Level] = mapped_column(_enum(Level))
    status: Mapped[SignalStatus] = mapped_column(_enum(SignalStatus), default=SignalStatus.open, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    student: Mapped[User] = relationship()
    category: Mapped[Category] = relationship()


class Mentorship(Base):
    __tablename__ = "mentorships"

    id: Mapped[int] = mapped_column(primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"))
    signal_id: Mapped[int | None] = mapped_column(ForeignKey("signals.id", ondelete="SET NULL"))
    initiated_by: Mapped[Mode] = mapped_column(_enum(Mode))
    status: Mapped[MentorshipStatus] = mapped_column(_enum(MentorshipStatus), default=MentorshipStatus.pending)
    match_score: Mapped[float | None] = mapped_column(Float)
    student_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    mentor_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    unlocked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    student: Mapped[User] = relationship(foreign_keys=[student_id])
    mentor: Mapped[User] = relationship(foreign_keys=[mentor_id])
    category: Mapped[Category] = relationship()
    sessions: Mapped[list["MentorshipSession"]] = relationship(
        back_populates="mentorship", cascade="all, delete-orphan", order_by="MentorshipSession.scheduled_at"
    )


class MentorshipSession(Base):
    __tablename__ = "mentorship_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    mentorship_id: Mapped[int] = mapped_column(ForeignKey("mentorships.id", ondelete="CASCADE"), index=True)
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    duration_min: Mapped[int] = mapped_column(Integer, default=60)
    status: Mapped[SessionStatus] = mapped_column(_enum(SessionStatus), default=SessionStatus.proposed)
    note: Mapped[str] = mapped_column(String(500), default="")

    mentorship: Mapped[Mentorship] = relationship(back_populates="sessions")


class Workshop(Base):
    __tablename__ = "workshops"
    __table_args__ = (
        CheckConstraint("min_participants >= 1 AND max_participants >= min_participants"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    mentor_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("categories.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text, default="")
    level: Mapped[Level] = mapped_column(_enum(Level))
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    duration_min: Mapped[int] = mapped_column(Integer, default=90)
    min_participants: Mapped[int] = mapped_column(Integer, default=4)
    max_participants: Mapped[int] = mapped_column(Integer, default=6)
    meeting_url: Mapped[str | None] = mapped_column(String(255))
    status: Mapped[WorkshopStatus] = mapped_column(_enum(WorkshopStatus), default=WorkshopStatus.open, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    mentor: Mapped[User] = relationship()
    category: Mapped[Category] = relationship()
    participants: Mapped[list["WorkshopParticipant"]] = relationship(
        back_populates="workshop", cascade="all, delete-orphan"
    )


class WorkshopParticipant(Base):
    __tablename__ = "workshop_participants"

    workshop_id: Mapped[int] = mapped_column(ForeignKey("workshops.id", ondelete="CASCADE"), primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    workshop: Mapped[Workshop] = relationship(back_populates="participants")
    student: Mapped[User] = relationship()
