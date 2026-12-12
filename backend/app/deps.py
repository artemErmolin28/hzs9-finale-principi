from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import Category, User
from .security import decode_token

_bearer = HTTPBearer(auto_error=False)

DB = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DB, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> User:
    user_id = decode_token(creds.credentials) if creds else None
    user = db.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Niste prijavljeni")
    return user


def get_optional_user(
    db: DB, creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)]
) -> User | None:
    user_id = decode_token(creds.credentials) if creds else None
    return db.get(User, user_id) if user_id else None


CurrentUser = Annotated[User, Depends(get_current_user)]
OptionalUser = Annotated[User | None, Depends(get_optional_user)]


def category_by_slug(db: Session, slug: str) -> Category:
    cat = db.scalar(select(Category).where(Category.slug == slug))
    if not cat:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Nepoznata oblast: {slug}")
    return cat
