from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./mentorstvo.db"
    jwt_secret: str = "dev-secret-promeni-me-u-produkciji-32b"
    jwt_expire_minutes: int = 60 * 24 * 7
    front_dir: str = "../front"


settings = Settings()
