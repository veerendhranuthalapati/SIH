from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "KISANLINK AI"
    debug: bool = True
    secret_key: str = "change-me-in-production-use-env-var"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24

    database_url: str = "postgresql://kisanlink:kisanlink@localhost:5432/kisanlink"
    use_sqlite: bool = False
    sqlite_path: str = "./kisanlink.db"

    platform_fee_percent: float = 2.0
    default_logistics_cost_per_km_per_kg: float = 0.002

    bhashini_api_key: str = ""
    bhashini_user_id: str = ""
    gemini_api_key: str = ""
    voice_provider: str = "mock"  # mock | bhashini | gemini

    cors_origins: str = (
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:3001,http://127.0.0.1:3001,"
        "https://sih-bay-alpha.vercel.app"
    )

    @property
    def sqlalchemy_database_url(self) -> str:
        if self.use_sqlite:
            return f"sqlite:///{self.sqlite_path}"
        return self.database_url

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
