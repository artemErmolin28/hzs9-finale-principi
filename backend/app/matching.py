"""Jednostavna heuristika za Blind Matching (skor 0–1).

Placeholder za AI: potpis score(student, mentor, category_id) ostaje isti
kad se ovo zameni modelom.
"""

from .models import Level, SkillRole, User

_LEVEL = {Level.beginner: 0, Level.intermediate: 1, Level.advanced: 2}


def score(student: User, mentor: User, category_id: int) -> float:
    teach = next(
        (s for s in mentor.skills if s.role == SkillRole.teach and s.category_id == category_id), None
    )
    if teach is None:
        return 0.0
    learn = next(
        (s for s in student.skills if s.role == SkillRole.learn and s.category_id == category_id), None
    )

    total = 0.4  # mentor predaje traženu oblast
    if learn is not None:
        gap = _LEVEL[teach.level] - _LEVEL[learn.level]
        total += 0.25 if gap >= 1 else (0.1 if gap == 0 else 0.0)
    else:
        total += 0.1

    if student.vibe and mentor.vibe:
        if student.vibe.learning_style == mentor.vibe.learning_style:
            total += 0.15
        if student.vibe.pace == mentor.vibe.pace:
            total += 0.1
        if student.vibe.energy == mentor.vibe.energy:
            total += 0.05

    if teach.verification_status.value == "verified":
        total += 0.05
    return round(min(total, 1.0), 2)
