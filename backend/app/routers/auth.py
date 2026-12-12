from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DB
from ..models import User
from ..schemas import LoginIn, RegisterIn, TokenOut
from ..security import create_token, hash_password, new_anon_code, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(data: RegisterIn, db: DB):
    email = data.email.lower()
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Nalog sa ovim emailom već postoji")
    code = new_anon_code()
    while db.scalar(select(User.id).where(User.anon_code == code)):
        code = new_anon_code()
    user = User(
        email=email,
        password_hash=hash_password(data.password),
        full_name=data.full_name,
        city=data.city,
        school=data.school,
        contact=data.contact,
        anon_code=code,
    )
    db.add(user)
    db.commit()
    return TokenOut(access_token=create_token(user.id))


@router.post("/login", response_model=TokenOut)
def login(data: LoginIn, db: DB):
    user = db.scalar(select(User).where(User.email == data.email.lower()))
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Pogrešan email ili lozinka")
    return TokenOut(access_token=create_token(user.id))
