from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Category

# isto kao "Osam oblasti talenata" na front/index.html
CATEGORIES = [
    ("programiranje", "Programiranje", "Web, Python, algoritmi", "code"),
    ("matematika", "Matematika", "Analiza, algebra, takmičenja", "calculator"),
    ("prirodne-nauke", "Prirodne nauke", "Fizika, hemija, biologija", "atom"),
    ("jezici", "Jezici", "Engleski, nemački, španski", "languages"),
    ("dizajn", "Dizajn", "Figma, UI/UX, grafika", "pen-tool"),
    ("umetnost", "Umetnost", "Crtanje, slikanje, foto", "palette"),
    ("muzika", "Muzika", "Gitara, klavir, produkcija", "music"),
    ("sport", "Sport", "Trening, ishrana, taktika", "dumbbell"),
]


def seed_categories(db: Session) -> None:
    existing = set(db.scalars(select(Category.slug)))
    for slug, name, subtitle, icon in CATEGORIES:
        if slug not in existing:
            db.add(Category(slug=slug, name=name, subtitle=subtitle, icon=icon))
    db.commit()
